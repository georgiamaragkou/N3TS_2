import * as THREE from 'three';
import {
  evaluateConeCapFrame,
  evaluateConeSectorPoint,
  evaluateCylinderCapFrame,
  evaluateCylinderWallPoint,
} from '../geometry/curvedData';
import {
  analyzeNetDiagnostics,
  computePolyHingeTransform,
} from '../geometry/foldingMath';
import type {
  ConeNetConfig,
  CylinderNetConfig,
  NetDefinition,
  PolyFaceNode,
  Vec2,
  Vec3,
} from '../types/solids';

export interface ActiveNetInstance {
  group: THREE.Group;
  /** Meshes that the user can directly grab/drag vertically to fold */
  draggableMeshes: THREE.Object3D[];
  /** Update fold progress t in [0, 1] */
  setFoldProgress: (t: number) => void;
  /** Toggle and animate invalid-net red overlap & dashed yellow/orange open-edge highlights */
  setDiagnosticState: (active: boolean, elapsedSec: number) => void;
  /** Dispose all GPU resources cleanly */
  dispose: () => void;
}

const EDGE_COLOR = 0x1e293b;
const OVERLAP_RED = new THREE.Color('#ff3b30');
const OPEN_EDGE_YELLOW = 0xff9f0a;
const CURVE_SEGMENTS = 24;
const RADIAL_RINGS = 4;

/**
 * Create a crisp 5-pointed gold star mesh resting flat on the fixed base face.
 */
function createGoldStarBadge(): THREE.Mesh {
  const shape = new THREE.Shape();
  const outerR = 0.14;
  const innerR = 0.062;
  const points = 5;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  // Lay flat on XZ plane facing +Y
  geom.rotateX(-Math.PI / 2);

  const mat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0x78350f,
    emissiveIntensity: 0.25,
    roughness: 0.28,
    metalness: 0.72,
  });

  const star = new THREE.Mesh(geom, mat);
  star.position.y = 0.008;
  star.name = 'base-gold-star';
  return star;
}

/**
 * Create a convex polygon BufferGeometry lying in the XZ plane (y = 0) with upward normal +Y.
 */
function createPolygonXZGeometry(vertices: Vec2[]): THREE.BufferGeometry {
  const n = vertices.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < n; i++) {
    positions.push(vertices[i][0], 0, vertices[i][1]);
    uvs.push(vertices[i][0] * 0.5 + 0.5, vertices[i][1] * 0.5 + 0.5);
  }

  // Fan triangulation (all faces are convex quads or triangles)
  // Note: vertices are ordered SW -> SE -> NE -> NW, which is CCW when viewed from +Y
  // so (0, i+1, i) or (0, i, i+1)? Check cross product:
  // (V1 - V0) x (V2 - V0) for SW(-1,1), SE(1,1), NE(1,-1):
  // (2, 0, 0) x (2, 0, -2) = (0, +4, 0) = +Y!
  // So winding (0, i, i+1) faces +Y!
  for (let i = 1; i < n - 1; i++) {
    indices.push(0, i, i + 1);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Build crisp perimeter outline for a flat XZ polygon.
 */
function createPolygonOutline(vertices: Vec2[]): THREE.LineSegments {
  const pts: number[] = [];
  const n = vertices.length;
  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    pts.push(a[0], 0.004, a[1], b[0], 0.004, b[1]);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const mat = new THREE.LineBasicMaterial({ color: EDGE_COLOR });
  return new THREE.LineSegments(geom, mat);
}

/**
 * Create bold, unmistakable 3D dashed glowing yellow/orange edge highlights for open/unclosed edges.
 */
function createOpenEdgesHighlight(edges: Array<{ start: Vec3; end: Vec3 }>): {
  group: THREE.Group;
  material: THREE.MeshBasicMaterial;
} {
  const group = new THREE.Group();
  group.name = 'open-edges-highlight';

  const material = new THREE.MeshBasicMaterial({
    color: OPEN_EDGE_YELLOW,
    transparent: true,
    opacity: 0.96,
    depthTest: false,
  });

  if (edges.length === 0) {
    group.visible = false;
    return { group, material };
  }

  const dashLen = 0.11;
  const gapLen = 0.065;
  const radius = 0.022;
  const unitCyl = new THREE.CylinderGeometry(radius, radius, 1, 6);
  const upVec = new THREE.Vector3(0, 1, 0);
  const aVec = new THREE.Vector3();
  const bVec = new THREE.Vector3();
  const dirVec = new THREE.Vector3();
  const midVec = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  const transforms: THREE.Matrix4[] = [];

  for (const e of edges) {
    aVec.set(e.start[0], e.start[1], e.start[2]);
    bVec.set(e.end[0], e.end[1], e.end[2]);
    dirVec.subVectors(bVec, aVec);
    const totalLen = dirVec.length();
    if (totalLen < 1e-4) continue;
    dirVec.divideScalar(totalLen);
    quat.setFromUnitVectors(upVec, dirVec);

    if (totalLen <= dashLen * 1.4) {
      // Short curved arc segment: show as one crisp dash
      midVec.addVectors(aVec, bVec).multiplyScalar(0.5);
      const m = new THREE.Matrix4().compose(
        midVec,
        quat,
        new THREE.Vector3(1, totalLen * 0.72, 1)
      );
      transforms.push(m);
    } else {
      let dist = 0;
      while (dist < totalLen) {
        const segLen = Math.min(dashLen, totalLen - dist);
        if (segLen > 0.025) {
          midVec.copy(aVec).addScaledVector(dirVec, dist + segLen * 0.5);
          const m = new THREE.Matrix4().compose(
            midVec,
            quat,
            new THREE.Vector3(1, segLen, 1)
          );
          transforms.push(m);
        }
        dist += dashLen + gapLen;
      }
    }
  }

  if (transforms.length > 0) {
    const inst = new THREE.InstancedMesh(unitCyl, material, transforms.length);
    transforms.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.frustumCulled = false;
    inst.renderOrder = 14;
    group.add(inst);
  } else {
    unitCyl.dispose();
  }

  group.visible = false;
  return { group, material };
}

interface HingeBinding {
  pivot: THREE.Group;
  targetAngle: number;
}

interface OverlapMaterialBinding {
  faceId: string;
  material: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
}

/**
 * Build a hierarchical Three.js parent-child hinge scene graph for any polyhedron net.
 */
function buildPolyhedronNetInstance(net: NetDefinition, rootNode: PolyFaceNode): ActiveNetInstance {
  const rootGroup = new THREE.Group();
  rootGroup.name = `net-${net.id}`;

  const hinges: HingeBinding[] = [];
  const draggableMeshes: THREE.Object3D[] = [];
  const faceMaterials: OverlapMaterialBinding[] = [];

  const diagnostics = analyzeNetDiagnostics(net, 1);
  const overlapSet = new Set(diagnostics.overlappingFaceIds);

  function createFaceSubtree(node: PolyFaceNode, depth: number): THREE.Group {
    const faceGroup = new THREE.Group();
    faceGroup.name = `face-${node.id}`;

    const geom = createPolygonXZGeometry(node.vertices);
    const baseColor = new THREE.Color(node.color);

    const mat = new THREE.MeshStandardMaterial({
      color: baseColor.clone(),
      roughness: 0.52,
      metalness: 0.06,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: depth * 0.5,
      polygonOffsetUnits: depth * 0.5,
    });

    const mesh = new THREE.Mesh(geom, mat);
    mesh.name = `mesh-${node.id}`;
    mesh.userData.faceId = node.id;
    faceGroup.add(mesh);

    // Crisp dark edge outline using EdgesGeometry + polygon outline
    const edgesGeom = new THREE.EdgesGeometry(geom, 10);
    const edgesLines = new THREE.LineSegments(
      edgesGeom,
      new THREE.LineBasicMaterial({ color: EDGE_COLOR })
    );
    edgesLines.position.y = 0.002;
    faceGroup.add(edgesLines);

    // Perimeter outline on both sides for ultra-crisp dark edges at every angle
    const outlineTop = createPolygonOutline(node.vertices);
    const outlineBot = createPolygonOutline(node.vertices);
    outlineBot.position.y = -0.008;
    faceGroup.add(outlineTop, outlineBot);

    if (node.isBase) {
      const star = createGoldStarBadge();
      // Center star at face centroid
      const cx = node.vertices.reduce((acc, v) => acc + v[0], 0) / node.vertices.length;
      const cz = node.vertices.reduce((acc, v) => acc + v[1], 0) / node.vertices.length;
      star.position.set(cx, 0.008, cz);
      faceGroup.add(star);
    } else {
      draggableMeshes.push(mesh);
    }

    faceMaterials.push({ faceId: node.id, material: mat, baseColor });

    for (const child of node.children) {
      const hinge = computePolyHingeTransform(
        node.vertices,
        child.parentEdgeIndex,
        child.face.vertices,
        child.childEdgeIndex
      );

      const hingeAnchor = new THREE.Group();
      hingeAnchor.position.copy(hinge.anchorPos);
      hingeAnchor.rotation.y = hinge.anchorYaw;

      const hingePivot = new THREE.Group();
      hingeAnchor.add(hingePivot);

      const childFaceGroup = createFaceSubtree(child.face, depth + 1);
      childFaceGroup.position.copy(hinge.childOffset);
      childFaceGroup.rotation.y = hinge.childYaw;
      hingePivot.add(childFaceGroup);

      faceGroup.add(hingeAnchor);
      hinges.push({ pivot: hingePivot, targetAngle: child.targetAngle });
    }

    return faceGroup;
  }

  const netTree = createFaceSubtree(rootNode, 0);
  rootGroup.add(netTree);

  const openHighlight = createOpenEdgesHighlight(diagnostics.openEdges);
  rootGroup.add(openHighlight.group);

  function setFoldProgress(t: number) {
    const clampedT = Math.max(0, Math.min(1, t));
    for (const h of hinges) {
      h.pivot.rotation.z = clampedT * h.targetAngle;
    }
  }

  function setDiagnosticState(active: boolean, elapsedSec: number) {
    const showInvalid = active && !net.isValid;
    openHighlight.group.visible = showInvalid && diagnostics.openEdges.length > 0;

    if (showInvalid) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.0);
      const opacity = 0.66 + pulse * 0.24;
      const emissiveIntensity = 0.35 + pulse * 0.4;
      for (const fm of faceMaterials) {
        if (overlapSet.has(fm.faceId)) {
          fm.material.color.copy(OVERLAP_RED);
          fm.material.emissive.copy(OVERLAP_RED);
          fm.material.emissiveIntensity = emissiveIntensity;
          fm.material.transparent = true;
          fm.material.opacity = opacity;
          fm.material.needsUpdate = true;
        }
      }
      openHighlight.material.opacity = 0.78 + pulse * 0.22;
    } else {
      for (const fm of faceMaterials) {
        fm.material.color.copy(fm.baseColor);
        fm.material.emissive.setHex(0x000000);
        fm.material.emissiveIntensity = 0;
        if (fm.material.transparent) {
          fm.material.transparent = false;
          fm.material.opacity = 1;
          fm.material.needsUpdate = true;
        }
      }
    }
  }

  function dispose() {
    disposeObjectTree(rootGroup);
  }

  setFoldProgress(0);
  return {
    group: rootGroup,
    draggableMeshes,
    setFoldProgress,
    setDiagnosticState,
    dispose,
  };
}

/**
 * Helper to orient a CircleGeometry (default in XY plane facing +Z) onto an orthonormal CapFrame.
 */
const _capMatrix = new THREE.Matrix4();
const _uVec = new THREE.Vector3();
const _vVec = new THREE.Vector3();
const _nVec = new THREE.Vector3();

function applyCapFrameToMesh(
  mesh: THREE.Object3D,
  frame: { center: Vec3; uAxis: Vec3; vAxis: Vec3; normal: Vec3 }
) {
  _uVec.set(frame.uAxis[0], frame.uAxis[1], frame.uAxis[2]).normalize();
  _vVec.set(frame.vAxis[0], frame.vAxis[1], frame.vAxis[2]).normalize();
  _nVec.set(frame.normal[0], frame.normal[1], frame.normal[2]).normalize();

  _capMatrix.makeBasis(_uVec, _vVec, _nVec);
  mesh.position.set(frame.center[0], frame.center[1], frame.center[2]);
  mesh.quaternion.setFromRotationMatrix(_capMatrix);
}

/**
 * Build procedural 24-segment rolling Cylinder net.
 */
function buildCylinderNetInstance(net: NetDefinition, config: CylinderNetConfig): ActiveNetInstance {
  const rootGroup = new THREE.Group();
  rootGroup.name = `net-${net.id}`;

  const draggableMeshes: THREE.Object3D[] = [];
  const diagnostics = analyzeNetDiagnostics(net, 1);
  const overlapSet = new Set(diagnostics.overlappingFaceIds);

  const C = 2 * Math.PI * config.radius;
  const width = config.widthRatio * C;
  const cols = CURVE_SEGMENTS;
  const rows = RADIAL_RINGS;

  // Build indexed grid BufferGeometry for the rolling wall
  const vertexCount = (cols + 1) * (rows + 1);
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices: number[] = [];

  for (let r = 0; r <= rows; r++) {
    const vFrac = r / rows;
    for (let c = 0; c <= cols; c++) {
      const uFrac = c / cols;
      const idx = r * (cols + 1) + c;
      uvs[idx * 2] = uFrac;
      uvs[idx * 2 + 1] = vFrac;
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = (r + 1) * (cols + 1) + c;
      const e = d + 1;
      indices.push(a, d, b);
      indices.push(b, d, e);
    }
  }

  const wallGeom = new THREE.BufferGeometry();
  wallGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  wallGeom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  wallGeom.setIndex(indices);

  const wallBaseColor = new THREE.Color(config.wallColor);
  const wallMat = new THREE.MeshStandardMaterial({
    color: wallBaseColor.clone(),
    roughness: 0.58,
    metalness: 0.04,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });

  const wallMesh = new THREE.Mesh(wallGeom, wallMat);
  rootGroup.add(wallMesh);
  draggableMeshes.push(wallMesh);

  // Dynamic perimeter outline around the rolling wall
  const borderPointCount = 2 * (cols + 1) + 2;
  const borderPositions = new Float32Array((cols * 2 + 2) * 2 * 3);
  const borderGeom = new THREE.BufferGeometry();
  borderGeom.setAttribute('position', new THREE.BufferAttribute(borderPositions, 3));
  const borderLines = new THREE.LineSegments(
    borderGeom,
    new THREE.LineBasicMaterial({ color: EDGE_COLOR })
  );
  rootGroup.add(borderLines);
  void borderPointCount;

  // Gold star on fixed bottom contact center line (0, 0.008, 0)
  const star = createGoldStarBadge();
  star.position.set(0, 0.008, 0);
  rootGroup.add(star);

  // Two circular caps
  const capBindings: Array<{
    id: string;
    group: THREE.Group;
    material: THREE.MeshStandardMaterial;
    baseColor: THREE.Color;
  }> = [];

  config.caps.forEach((capCfg, i) => {
    const capGroup = new THREE.Group();
    const capGeom = new THREE.CircleGeometry(config.radius, 32);
    const baseColor = new THREE.Color(capCfg.color);
    const capMat = new THREE.MeshStandardMaterial({
      color: baseColor.clone(),
      roughness: 0.5,
      metalness: 0.06,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: (i + 1) * 0.8,
      polygonOffsetUnits: (i + 1) * 0.8,
    });

    const capMesh = new THREE.Mesh(capGeom, capMat);
    capGroup.add(capMesh);

    // Crisp rim outline around cap
    const rimEdges = new THREE.EdgesGeometry(capGeom, 10);
    const rimLine = new THREE.LineSegments(
      rimEdges,
      new THREE.LineBasicMaterial({ color: EDGE_COLOR })
    );
    capGroup.add(rimLine);

    rootGroup.add(capGroup);
    draggableMeshes.push(capMesh);
    capBindings.push({ id: capCfg.id, group: capGroup, material: capMat, baseColor });
  });

  const openHighlight = createOpenEdgesHighlight(diagnostics.openEdges);
  rootGroup.add(openHighlight.group);

  function setFoldProgress(t: number) {
    const posAttr = wallGeom.attributes.position as THREE.BufferAttribute;
    for (let r = 0; r <= rows; r++) {
      const z = -config.height / 2 + (config.height * r) / rows;
      for (let c = 0; c <= cols; c++) {
        const s = -width / 2 + (width * c) / cols;
        const p = evaluateCylinderWallPoint(config, s, z, t);
        const idx = r * (cols + 1) + c;
        posAttr.setXYZ(idx, p[0], p[1], p[2]);
      }
    }
    posAttr.needsUpdate = true;
    wallGeom.computeVertexNormals();
    wallGeom.computeBoundingSphere();

    // Update dynamic perimeter outline segments (north rim, south rim, left edge, right edge)
    const bAttr = borderGeom.attributes.position as THREE.BufferAttribute;
    let ptr = 0;
    const zN = -config.height / 2;
    const zS = config.height / 2;
    for (let c = 0; c < cols; c++) {
      const s0 = -width / 2 + (width * c) / cols;
      const s1 = -width / 2 + (width * (c + 1)) / cols;
      const n0 = evaluateCylinderWallPoint(config, s0, zN, t);
      const n1 = evaluateCylinderWallPoint(config, s1, zN, t);
      bAttr.setXYZ(ptr++, n0[0], n0[1], n0[2]);
      bAttr.setXYZ(ptr++, n1[0], n1[1], n1[2]);

      const so0 = evaluateCylinderWallPoint(config, s0, zS, t);
      const so1 = evaluateCylinderWallPoint(config, s1, zS, t);
      bAttr.setXYZ(ptr++, so0[0], so0[1], so0[2]);
      bAttr.setXYZ(ptr++, so1[0], so1[1], so1[2]);
    }
    const ln = evaluateCylinderWallPoint(config, -width / 2, zN, t);
    const ls = evaluateCylinderWallPoint(config, -width / 2, zS, t);
    const rn = evaluateCylinderWallPoint(config, width / 2, zN, t);
    const rs = evaluateCylinderWallPoint(config, width / 2, zS, t);
    bAttr.setXYZ(ptr++, ln[0], ln[1], ln[2]);
    bAttr.setXYZ(ptr++, ls[0], ls[1], ls[2]);
    bAttr.setXYZ(ptr++, rn[0], rn[1], rn[2]);
    bAttr.setXYZ(ptr++, rs[0], rs[1], rs[2]);
    bAttr.needsUpdate = true;
    borderGeom.computeBoundingSphere();

    // Update circular caps
    capBindings.forEach((cap, idx) => {
      const frame = evaluateCylinderCapFrame(config, idx, t);
      applyCapFrameToMesh(cap.group, frame);
    });
  }

  function setDiagnosticState(active: boolean, elapsedSec: number) {
    const showInvalid = active && !net.isValid;
    openHighlight.group.visible = showInvalid && diagnostics.openEdges.length > 0;

    if (showInvalid) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.0);
      const opacity = 0.66 + pulse * 0.24;
      const emissiveIntensity = 0.35 + pulse * 0.4;
      for (const cap of capBindings) {
        if (overlapSet.has(cap.id)) {
          cap.material.color.copy(OVERLAP_RED);
          cap.material.emissive.copy(OVERLAP_RED);
          cap.material.emissiveIntensity = emissiveIntensity;
          cap.material.transparent = true;
          cap.material.opacity = opacity;
          cap.material.needsUpdate = true;
        }
      }
      openHighlight.material.opacity = 0.78 + pulse * 0.22;
    } else {
      for (const cap of capBindings) {
        cap.material.color.copy(cap.baseColor);
        cap.material.emissive.setHex(0x000000);
        cap.material.emissiveIntensity = 0;
        if (cap.material.transparent) {
          cap.material.transparent = false;
          cap.material.opacity = 1;
          cap.material.needsUpdate = true;
        }
      }
    }
  }

  function dispose() {
    disposeObjectTree(rootGroup);
  }

  setFoldProgress(0);
  return {
    group: rootGroup,
    draggableMeshes,
    setFoldProgress,
    setDiagnosticState,
    dispose,
  };
}

/**
 * Build procedural 24-segment rolling Cone net.
 */
function buildConeNetInstance(net: NetDefinition, config: ConeNetConfig): ActiveNetInstance {
  const rootGroup = new THREE.Group();
  rootGroup.name = `net-${net.id}`;
  // Orient in 3/4 side profile on the desk so both the pink cone body/apex and golden base circle read clearly
  rootGroup.rotation.y = -Math.PI * 0.62;

  const draggableMeshes: THREE.Object3D[] = [];
  const diagnostics = analyzeNetDiagnostics(net, 1);
  const overlapSet = new Set(diagnostics.overlappingFaceIds);

  const R = config.baseRadius;
  const L = config.slantHeight;
  const thetaFull = (2 * Math.PI * R) / L;
  const thetaActual = thetaFull * config.angleRatio;

  const cols = CURVE_SEGMENTS;
  const rows = RADIAL_RINGS;

  // Sector mesh: rows from apex (r=0, slightly > 0 for clean normals except tip) to rim (r=rows)
  const vertexCount = (cols + 1) * (rows + 1);
  const positions = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices: number[] = [];

  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const idx = r * (cols + 1) + c;
      uvs[idx * 2] = c / cols;
      uvs[idx * 2 + 1] = r / rows;
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + 1;
      const d = (r + 1) * (cols + 1) + c;
      const e = d + 1;
      indices.push(a, d, b);
      indices.push(b, d, e);
    }
  }

  const sectorGeom = new THREE.BufferGeometry();
  sectorGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  sectorGeom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  sectorGeom.setIndex(indices);

  const sectorBaseColor = new THREE.Color(config.sectorColor);
  const sectorMat = new THREE.MeshStandardMaterial({
    color: sectorBaseColor.clone(),
    roughness: 0.58,
    metalness: 0.04,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });

  const sectorMesh = new THREE.Mesh(sectorGeom, sectorMat);
  rootGroup.add(sectorMesh);
  draggableMeshes.push(sectorMesh);

  // Dynamic perimeter outline (curved rim + 2 straight radial edges)
  const borderPositions = new Float32Array((cols + 2) * 2 * 3);
  const borderGeom = new THREE.BufferGeometry();
  borderGeom.setAttribute('position', new THREE.BufferAttribute(borderPositions, 3));
  const borderLines = new THREE.LineSegments(
    borderGeom,
    new THREE.LineBasicMaterial({ color: EDGE_COLOR })
  );
  rootGroup.add(borderLines);

  // Gold star on fixed center generator of cone sector (rho = 0.55 * L, alpha = 0)
  const star = createGoldStarBadge();
  const starPos = evaluateConeSectorPoint(config, L * 0.55, 0, 0);
  star.position.set(starPos[0], 0.008, starPos[2]);
  rootGroup.add(star);

  // Base circular disc
  const capGroup = new THREE.Group();
  const capGeom = new THREE.CircleGeometry(R, 32);
  const capBaseColor = new THREE.Color(config.capColor);
  const capMat = new THREE.MeshStandardMaterial({
    color: capBaseColor.clone(),
    roughness: 0.58,
    metalness: 0.04,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const capMesh = new THREE.Mesh(capGeom, capMat);
  capGroup.add(capMesh);

  const capRim = new THREE.LineSegments(
    new THREE.EdgesGeometry(capGeom, 10),
    new THREE.LineBasicMaterial({ color: EDGE_COLOR })
  );
  capGroup.add(capRim);

  rootGroup.add(capGroup);
  draggableMeshes.push(capMesh);

  const openHighlight = createOpenEdgesHighlight(diagnostics.openEdges);
  rootGroup.add(openHighlight.group);

  function setFoldProgress(t: number) {
    const posAttr = sectorGeom.attributes.position as THREE.BufferAttribute;
    for (let r = 0; r <= rows; r++) {
      const rho = r === 0 ? 0.002 : (L * r) / rows;
      for (let c = 0; c <= cols; c++) {
        const alpha = -thetaActual / 2 + (thetaActual * c) / cols;
        const p = evaluateConeSectorPoint(config, rho, alpha, t);
        const idx = r * (cols + 1) + c;
        posAttr.setXYZ(idx, p[0], p[1], p[2]);
      }
    }
    posAttr.needsUpdate = true;
    sectorGeom.computeVertexNormals();
    sectorGeom.computeBoundingSphere();

    // Update perimeter outline
    const bAttr = borderGeom.attributes.position as THREE.BufferAttribute;
    let ptr = 0;
    for (let c = 0; c < cols; c++) {
      const a0 = -thetaActual / 2 + (thetaActual * c) / cols;
      const a1 = -thetaActual / 2 + (thetaActual * (c + 1)) / cols;
      const p0 = evaluateConeSectorPoint(config, L, a0, t);
      const p1 = evaluateConeSectorPoint(config, L, a1, t);
      bAttr.setXYZ(ptr++, p0[0], p0[1], p0[2]);
      bAttr.setXYZ(ptr++, p1[0], p1[1], p1[2]);
    }
    const apex = evaluateConeSectorPoint(config, 0, 0, t);
    const leftRim = evaluateConeSectorPoint(config, L, -thetaActual / 2, t);
    const rightRim = evaluateConeSectorPoint(config, L, thetaActual / 2, t);
    bAttr.setXYZ(ptr++, apex[0], apex[1], apex[2]);
    bAttr.setXYZ(ptr++, leftRim[0], leftRim[1], leftRim[2]);
    bAttr.setXYZ(ptr++, apex[0], apex[1], apex[2]);
    bAttr.setXYZ(ptr++, rightRim[0], rightRim[1], rightRim[2]);
    bAttr.needsUpdate = true;
    borderGeom.computeBoundingSphere();

    // Update base circle frame
    const frame = evaluateConeCapFrame(config, t);
    applyCapFrameToMesh(capGroup, frame);
  }

  function setDiagnosticState(active: boolean, elapsedSec: number) {
    const showInvalid = active && !net.isValid;
    openHighlight.group.visible = showInvalid && diagnostics.openEdges.length > 0;

    if (showInvalid) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 5.0);
      const opacity = 0.66 + pulse * 0.24;
      const emissiveIntensity = 0.35 + pulse * 0.4;
      if (overlapSet.has('cone-cap')) {
        capMat.color.copy(OVERLAP_RED);
        capMat.emissive.copy(OVERLAP_RED);
        capMat.emissiveIntensity = emissiveIntensity;
        capMat.transparent = true;
        capMat.opacity = opacity;
        capMat.needsUpdate = true;
      }
      if (overlapSet.has('cone-sector')) {
        sectorMat.color.copy(OVERLAP_RED);
        sectorMat.emissive.copy(OVERLAP_RED);
        sectorMat.emissiveIntensity = emissiveIntensity * 0.7;
        sectorMat.transparent = true;
        sectorMat.opacity = opacity;
        sectorMat.needsUpdate = true;
      }
      openHighlight.material.opacity = 0.78 + pulse * 0.22;
    } else {
      capMat.color.copy(capBaseColor);
      capMat.emissive.setHex(0x000000);
      capMat.emissiveIntensity = 0;
      if (capMat.transparent) {
        capMat.transparent = false;
        capMat.opacity = 1;
        capMat.needsUpdate = true;
      }
      sectorMat.color.copy(sectorBaseColor);
      sectorMat.emissive.setHex(0x000000);
      sectorMat.emissiveIntensity = 0;
      if (sectorMat.transparent) {
        sectorMat.transparent = false;
        sectorMat.opacity = 1;
        sectorMat.needsUpdate = true;
      }
    }
  }

  function dispose() {
    disposeObjectTree(rootGroup);
  }

  setFoldProgress(0);
  return {
    group: rootGroup,
    draggableMeshes,
    setFoldProgress,
    setDiagnosticState,
    dispose,
  };
}

export function buildActiveNetInstance(net: NetDefinition): ActiveNetInstance {
  if (net.geometry.type === 'polyhedron') {
    return buildPolyhedronNetInstance(net, net.geometry.root);
  }
  if (net.geometry.config.kind === 'cylinder') {
    return buildCylinderNetInstance(net, net.geometry.config);
  }
  return buildConeNetInstance(net, net.geometry.config);
}

export function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh | THREE.LineSegments;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}
