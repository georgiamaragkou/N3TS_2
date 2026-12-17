import * as THREE from 'three';
import { CURVED_SOLIDS, evaluateConeCapFrame, evaluateConeSectorPoint, evaluateCylinderCapFrame, evaluateCylinderWallPoint } from './curvedData';
import { POLYHEDRA_SOLIDS } from './polyhedraData';
import type {
  NetDefinition,
  PolyFaceNode,
  SolidDefinition,
  SolidId,
  Vec2,
  Vec3,
} from '../types/solids';

export const ALL_SOLIDS: SolidDefinition[] = [...POLYHEDRA_SOLIDS, ...CURVED_SOLIDS];

export function getSolidById(id: SolidId): SolidDefinition {
  const found = ALL_SOLIDS.find((s) => s.id === id);
  if (!found) {
    throw new Error(`Unknown solid: ${id}`);
  }
  return found;
}

export interface EvaluatedPolyFace {
  id: string;
  color: string;
  isBase: boolean;
  worldVertices: Vec3[];
  centroid: Vec3;
  normal: Vec3;
  worldMatrix: THREE.Matrix4;
}

export interface PolyHingeTransform {
  /** Midpoint of parent's shared edge in parent local XZ plane */
  anchorPos: THREE.Vector3;
  /** Y-rotation aligning local +X with parent's outward edge normal, +Z with hinge axis */
  anchorYaw: number;
  /** Local position of childFaceGroup inside hingePivot */
  childOffset: THREE.Vector3;
  /** Y-rotation of childFaceGroup inside hingePivot */
  childYaw: number;
  /** Shared edge length */
  edgeLength: number;
}

/**
 * Compute exact hinge anchor and child placement transforms for a parent-child polygon edge hinge.
 * Guarantees zero gap, zero twist, and upward (+Y) folding for positive angles.
 */
export function computePolyHingeTransform(
  parentVerts: Vec2[],
  parentEdgeIndex: number,
  childVerts: Vec2[],
  childEdgeIndex: number
): PolyHingeTransform {
  const pn = parentVerts.length;
  const pA = parentVerts[parentEdgeIndex];
  const pB = parentVerts[(parentEdgeIndex + 1) % pn];

  const pMidX = (pA[0] + pB[0]) / 2;
  const pMidZ = (pA[1] + pB[1]) / 2;

  const peX = pB[0] - pA[0];
  const peZ = pB[1] - pA[1];
  const pLen = Math.hypot(peX, peZ);
  const ux = peX / pLen;
  const uz = peZ / pLen;

  // Outward normal of parent edge = edgeDir x (0,1,0) = (-uz, 0, ux)
  const outX = -uz;
  const outZ = ux;

  // We want hingeAnchor's local +X to point along (outX, 0, outZ) and local +Z along (-ux, 0, -uz).
  // Rotation around Y by yaw maps:
  //   (1, 0, 0) -> (cos(yaw), 0, -sin(yaw))
  //   (0, 0, 1) -> (sin(yaw), 0, cos(yaw))
  // So cos(yaw) = outX, -sin(yaw) = outZ => yaw = atan2(-outZ, outX).
  const anchorYaw = Math.atan2(-outZ, outX);

  const cn = childVerts.length;
  const cA = childVerts[childEdgeIndex];
  const cB = childVerts[(childEdgeIndex + 1) % cn];

  const cMidX = (cA[0] + cB[0]) / 2;
  const cMidZ = (cA[1] + cB[1]) / 2;

  const ceX = cB[0] - cA[0];
  const ceZ = cB[1] - cA[1];
  const cLen = Math.hypot(ceX, ceZ);

  if (Math.abs(pLen - cLen) > 1e-3) {
    throw new Error(`Hinge edge length mismatch: parent=${pLen.toFixed(4)} vs child=${cLen.toFixed(4)}`);
  }

  const cux = ceX / cLen;
  const cuz = ceZ / cLen;
  // Child edge outward normal = (-cuz, 0, cux)
  const cOutX = -cuz;
  const cOutZ = cux;

  // Inside hingePivot, we want child's outward edge normal (cOutX, 0, cOutZ) to map to (-1, 0, 0)
  // so the child polygon extends into +X (outward from parent!).
  // R_y(childYaw) * (cOutX, 0, cOutZ) = (cos*cOutX + sin*cOutZ, 0, -sin*cOutX + cos*cOutZ) = (-1, 0, 0)
  // Angle of cOut in standard (x, -z) plane is thetaC = atan2(-cOutZ, cOutX).
  // We need thetaC + childYaw = PI => childYaw = PI - thetaC.
  const thetaC = Math.atan2(-cOutZ, cOutX);
  const childYaw = Math.PI - thetaC;

  // Rotate child midpoint (cMidX, 0, cMidZ) by childYaw and negate so midpoint lands at (0,0,0)
  const cosC = Math.cos(childYaw);
  const sinC = Math.sin(childYaw);
  const rotMidX = cosC * cMidX + sinC * cMidZ;
  const rotMidZ = -sinC * cMidX + cosC * cMidZ;

  return {
    anchorPos: new THREE.Vector3(pMidX, 0, pMidZ),
    anchorYaw,
    childOffset: new THREE.Vector3(-rotMidX, 0, -rotMidZ),
    childYaw,
    edgeLength: pLen,
  };
}

/**
 * Pure forward-kinematics evaluator for a polyhedron net at normalized fold progress t in [0, 1].
 */
export function evaluatePolyhedronNet(root: PolyFaceNode, t: number): EvaluatedPolyFace[] {
  const clampedT = Math.max(0, Math.min(1, t));
  const results: EvaluatedPolyFace[] = [];

  function traverse(node: PolyFaceNode, parentWorldMatrix: THREE.Matrix4) {
    const worldVertices: Vec3[] = node.vertices.map(([vx, vz]) => {
      const p = new THREE.Vector3(vx, 0, vz).applyMatrix4(parentWorldMatrix);
      return [p.x, p.y, p.z];
    });

    const cx = worldVertices.reduce((acc, v) => acc + v[0], 0) / worldVertices.length;
    const cy = worldVertices.reduce((acc, v) => acc + v[1], 0) / worldVertices.length;
    const cz = worldVertices.reduce((acc, v) => acc + v[2], 0) / worldVertices.length;

    const normalVec = new THREE.Vector3(0, 1, 0)
      .transformDirection(parentWorldMatrix)
      .normalize();

    results.push({
      id: node.id,
      color: node.color,
      isBase: Boolean(node.isBase),
      worldVertices,
      centroid: [cx, cy, cz],
      normal: [normalVec.x, normalVec.y, normalVec.z],
      worldMatrix: parentWorldMatrix.clone(),
    });

    for (const child of node.children) {
      const hinge = computePolyHingeTransform(
        node.vertices,
        child.parentEdgeIndex,
        child.face.vertices,
        child.childEdgeIndex
      );

      const mAnchor = new THREE.Matrix4()
        .makeTranslation(hinge.anchorPos.x, hinge.anchorPos.y, hinge.anchorPos.z)
        .multiply(new THREE.Matrix4().makeRotationY(hinge.anchorYaw));

      const mPivot = new THREE.Matrix4().makeRotationZ(clampedT * child.targetAngle);

      const mChild = new THREE.Matrix4()
        .makeTranslation(hinge.childOffset.x, hinge.childOffset.y, hinge.childOffset.z)
        .multiply(new THREE.Matrix4().makeRotationY(hinge.childYaw));

      const childWorld = parentWorldMatrix
        .clone()
        .multiply(mAnchor)
        .multiply(mPivot)
        .multiply(mChild);

      traverse(child.face, childWorld);
    }
  }

  traverse(root, new THREE.Matrix4().identity());
  return results;
}

export interface DiagnosticEdge {
  start: Vec3;
  end: Vec3;
}

export interface NetDiagnosticResult {
  overlappingFaceIds: string[];
  openEdges: DiagnosticEdge[];
  hasOverlap: boolean;
  hasOpenGap: boolean;
  isClosedValid: boolean;
}

function dist3(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/**
 * Analyze a polyhedron net at t = 1 to find exact overlapping faces and unmatched open edges.
 */
export function analyzePolyhedronDiagnostics(root: PolyFaceNode, t = 1): NetDiagnosticResult {
  const faces = evaluatePolyhedronNet(root, t);
  const overlappingSet = new Set<string>();

  // 1. Detect overlapping faces (centroids coincide within tolerance)
  for (let i = 0; i < faces.length; i++) {
    for (let j = i + 1; j < faces.length; j++) {
      if (dist3(faces[i].centroid, faces[j].centroid) < 0.08) {
        overlappingSet.add(faces[i].id);
        overlappingSet.add(faces[j].id);
      }
    }
  }

  // 2. Detect open/unclosed edges:
  // Deduplicate overlapping faces first so two colliding faces don't falsely "close" an open edge!
  const uniqueFaces: EvaluatedPolyFace[] = [];
  for (const f of faces) {
    const alreadyCovered = uniqueFaces.some((uf) => dist3(uf.centroid, f.centroid) < 0.08);
    if (!alreadyCovered) {
      uniqueFaces.push(f);
    }
  }

  // Collect all directed edges of unique faces and count how many unique faces share each geometric edge
  interface EdgeRec {
    start: Vec3;
    end: Vec3;
    count: number;
  }
  const edgeBuckets: EdgeRec[] = [];

  for (const f of uniqueFaces) {
    const n = f.worldVertices.length;
    for (let i = 0; i < n; i++) {
      const a = f.worldVertices[i];
      const b = f.worldVertices[(i + 1) % n];
      const match = edgeBuckets.find(
        (e) =>
          (dist3(e.start, a) < 0.04 && dist3(e.end, b) < 0.04) ||
          (dist3(e.start, b) < 0.04 && dist3(e.end, a) < 0.04)
      );
      if (match) {
        match.count += 1;
      } else {
        edgeBuckets.push({ start: a, end: b, count: 1 });
      }
    }
  }

  const openEdges: DiagnosticEdge[] = edgeBuckets
    .filter((e) => e.count === 1)
    .map((e) => ({ start: e.start, end: e.end }));

  const hasOverlap = overlappingSet.size > 0;
  const hasOpenGap = openEdges.length > 0;

  return {
    overlappingFaceIds: Array.from(overlappingSet),
    openEdges,
    hasOverlap,
    hasOpenGap,
    isClosedValid: !hasOverlap && !hasOpenGap,
  };
}

/**
 * Analyze a curved solid net (Cylinder or Cone) at t = 1 for overlapping caps or open seam/base gaps.
 */
export function analyzeCurvedDiagnostics(net: NetDefinition, t = 1): NetDiagnosticResult {
  if (net.geometry.type !== 'curved') {
    throw new Error('Expected curved net');
  }
  const cfg = net.geometry.config;
  const overlappingFaceIds: string[] = [];
  const openEdges: DiagnosticEdge[] = [];

  if (cfg.kind === 'cylinder') {
    const cap0 = evaluateCylinderCapFrame(cfg, 0, t);
    const cap1 = evaluateCylinderCapFrame(cfg, 1, t);

    // Check if both caps overlap on the same end
    if (dist3(cap0.center, cap1.center) < 0.08) {
      overlappingFaceIds.push(cfg.caps[0].id, cfg.caps[1].id);
    }

    // Check if either end (north or south) has no cap
    const hasNorth = cfg.caps.some((c) => c.edge === 'north');
    const hasSouth = cfg.caps.some((c) => c.edge === 'south');
    const C = 2 * Math.PI * cfg.radius;
    const width = cfg.widthRatio * C;
    const segs = 24;

    if (!hasNorth || !hasSouth) {
      const missingZ = !hasNorth ? -cfg.height / 2 : cfg.height / 2;
      for (let i = 0; i < segs; i++) {
        const s0 = -width / 2 + (width * i) / segs;
        const s1 = -width / 2 + (width * (i + 1)) / segs;
        openEdges.push({
          start: evaluateCylinderWallPoint(cfg, s0, missingZ, t),
          end: evaluateCylinderWallPoint(cfg, s1, missingZ, t),
        });
      }
    }

    // Check vertical seam closure
    const leftTop = evaluateCylinderWallPoint(cfg, -width / 2, -cfg.height / 2, t);
    const rightTop = evaluateCylinderWallPoint(cfg, width / 2, -cfg.height / 2, t);
    if (dist3(leftTop, rightTop) > 0.05) {
      const leftBot = evaluateCylinderWallPoint(cfg, -width / 2, cfg.height / 2, t);
      const rightBot = evaluateCylinderWallPoint(cfg, width / 2, cfg.height / 2, t);
      openEdges.push({ start: leftTop, end: leftBot });
      openEdges.push({ start: rightTop, end: rightBot });
      // Also highlight the exposed cap arc across the gap
      const openHalfAngle = Math.PI * (1 - cfg.widthRatio);
      for (const zVal of [-cfg.height / 2, cfg.height / 2]) {
        const arcSegs = 10;
        for (let i = 0; i < arcSegs; i++) {
          const a0 = Math.PI - openHalfAngle + (2 * openHalfAngle * i) / arcSegs;
          const a1 = Math.PI - openHalfAngle + (2 * openHalfAngle * (i + 1)) / arcSegs;
          openEdges.push({
            start: [cfg.radius * Math.sin(a0), cfg.radius * (1 - Math.cos(a0)), zVal],
            end: [cfg.radius * Math.sin(a1), cfg.radius * (1 - Math.cos(a1)), zVal],
          });
        }
      }
    }

    const hasOverlap = overlappingFaceIds.length > 0;
    const hasOpenGap = openEdges.length > 0;
    return {
      overlappingFaceIds,
      openEdges,
      hasOverlap,
      hasOpenGap,
      isClosedValid: !hasOverlap && !hasOpenGap,
    };
  }

  // Cone diagnostics
  const R = cfg.baseRadius;
  const L = cfg.slantHeight;
  const thetaFull = (2 * Math.PI * R) / L;
  const thetaActual = thetaFull * cfg.angleRatio;
  const capFrame = evaluateConeCapFrame(cfg, t);

  // Expected folded cone base center at t = 1:
  const H = Math.sqrt(L * L - R * R);
  const sinG = R / L;
  const cosG = H / L;
  const zOffset = -L * 0.45;
  const expectedBaseCenter: Vec3 = [0, H * sinG, H * cosG + zOffset];

  if (cfg.capAttachment.mode === 'radial' || dist3(capFrame.center, expectedBaseCenter) > 0.08) {
    overlappingFaceIds.push('cone-cap', 'cone-sector');
    // Open base rim around the entire cone rim
    const segs = 24;
    for (let i = 0; i < segs; i++) {
      const a0 = -thetaActual / 2 + (thetaActual * i) / segs;
      const a1 = -thetaActual / 2 + (thetaActual * (i + 1)) / segs;
      openEdges.push({
        start: evaluateConeSectorPoint(cfg, L, a0, t),
        end: evaluateConeSectorPoint(cfg, L, a1, t),
      });
    }
  }

  // Check radial seam closure
  const leftRim = evaluateConeSectorPoint(cfg, L, -thetaActual / 2, t);
  const rightRim = evaluateConeSectorPoint(cfg, L, thetaActual / 2, t);
  if (dist3(leftRim, rightRim) > 0.05) {
    const apex = evaluateConeSectorPoint(cfg, 0, 0, t);
    openEdges.push({ start: apex, end: leftRim });
    openEdges.push({ start: apex, end: rightRim });
  }

  const hasOverlap = overlappingFaceIds.length > 0;
  const hasOpenGap = openEdges.length > 0;
  return {
    overlappingFaceIds,
    openEdges,
    hasOverlap,
    hasOpenGap,
    isClosedValid: !hasOverlap && !hasOpenGap,
  };
}

export function analyzeNetDiagnostics(net: NetDefinition, t = 1): NetDiagnosticResult {
  if (net.geometry.type === 'polyhedron') {
    return analyzePolyhedronDiagnostics(net.geometry.root, t);
  }
  return analyzeCurvedDiagnostics(net, t);
}
