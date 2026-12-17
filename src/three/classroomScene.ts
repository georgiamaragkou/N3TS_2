import * as THREE from 'three';
import type { XrSessionMode } from '../types/solids';

export interface ClassroomEnvironment {
  /** Root container for desk + work mat (always visible in Desktop, VR, and AR passthrough) */
  deskGroup: THREE.Group;
  /** Classroom walls, floor, sunlit window, and board (hidden in AR passthrough) */
  roomGroup: THREE.Group;
  /** Translucent AR tabletop surface shown specifically in immersive-ar */
  arTabletopMat: THREE.Mesh;
  /** Set visual mode cleanly */
  applyMode: (mode: XrSessionMode, scene: THREE.Scene) => void;
  /** Dispose all procedural textures, geometries, and materials */
  dispose: () => void;
}

/**
 * Create a clean procedural classroom grid work-mat CanvasTexture (SRGBColorSpace).
 */
function createDeskMatTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Crisp soft sky-white geometry mat
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, size, size);

    // Subtle minor grid lines
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    const step = size / 16;
    for (let i = 0; i <= 16; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // Stronger major grid lines every 4 cells
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.5;
    for (let i = 0; i <= 16; i += 4) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // Soft center target ring
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.16, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Create a soft radial contact shadow CanvasTexture for grounded figure-ground depth without shadow maps.
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.24)');
    grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.09)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Create subtle light maple wood grain CanvasTexture for the classroom desk frame.
 */
function createMapleWoodTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#e7c9a3';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 3) {
      const shade = 212 + Math.floor(Math.sin(y * 0.17) * 10 + Math.cos(y * 0.06) * 8);
      ctx.fillStyle = `rgb(${shade}, ${shade - 26}, ${shade - 60})`;
      ctx.fillRect(0, y, size, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Build the bright, cheerful, lightweight classroom + desk environment (zero real-time shadow maps).
 */
export function buildClassroomEnvironment(maxAnisotropy: number): ClassroomEnvironment {
  const textures: THREE.Texture[] = [];
  const matTex = createDeskMatTexture(maxAnisotropy);
  const shadowTex = createContactShadowTexture();
  const woodTex = createMapleWoodTexture(maxAnisotropy);
  textures.push(matTex, shadowTex, woodTex);

  // ==========================================================
  // 1. COMPOSITE DESK & GEOMETRY MAT (y = 0 is work surface)
  // ==========================================================
  const deskGroup = new THREE.Group();
  deskGroup.name = 'classroom-desk';

  // Primary tabletop (sits just below y = 0 so work mat lies flush at y = -0.008)
  const tabletopMat = new THREE.MeshLambertMaterial({
    map: woodTex,
    color: 0xffffff,
  });
  const tabletop = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.24, 6.4), tabletopMat);
  tabletop.position.set(0, -0.14, 0);
  deskGroup.add(tabletop);

  // Trim molding around tabletop edge (contrasting satin slate metal)
  const trimMat = new THREE.MeshLambertMaterial({
    color: 0x64748b,
  });
  const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(8.68, 0.08, 0.08), trimMat);
  frontTrim.position.set(0, -0.14, 3.22);
  const backTrim = new THREE.Mesh(new THREE.BoxGeometry(8.68, 0.08, 0.08), trimMat);
  backTrim.position.set(0, -0.14, -3.22);
  deskGroup.add(frontTrim, backTrim);

  // 4 sturdy desk legs
  const legMat = new THREE.MeshLambertMaterial({
    color: 0x475569,
  });
  const legGeo = new THREE.CylinderGeometry(0.11, 0.09, 3.4, 10);
  const legOffsets: Array<[number, number]> = [
    [-3.8, -2.7],
    [3.8, -2.7],
    [-3.8, 2.7],
    [3.8, 2.7],
  ];
  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(lx, -1.94, lz);
    deskGroup.add(leg);
  }

  // Geometry grid work mat resting cleanly on tabletop (y = -0.015)
  const workMatGeom = new THREE.PlaneGeometry(7.2, 5.2);
  workMatGeom.rotateX(-Math.PI / 2);
  const workMatMaterial = new THREE.MeshLambertMaterial({
    map: matTex,
    color: 0xffffff,
  });
  const workMat = new THREE.Mesh(workMatGeom, workMatMaterial);
  workMat.position.y = -0.014;
  deskGroup.add(workMat);

  // Soft radial contact shadow beneath the active solid (y = -0.004)
  const shadowDiscGeom = new THREE.CircleGeometry(2.4, 24);
  shadowDiscGeom.rotateX(-Math.PI / 2);
  const shadowDiscMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const shadowDisc = new THREE.Mesh(shadowDiscGeom, shadowDiscMat);
  shadowDisc.position.y = -0.004;
  deskGroup.add(shadowDisc);

  // Translucent AR passthrough tabletop mat (only visible in immersive-ar)
  const arMatGeom = new THREE.CircleGeometry(3.2, 36);
  arMatGeom.rotateX(-Math.PI / 2);
  const arMatMaterial = new THREE.MeshLambertMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const arTabletopMat = new THREE.Mesh(arMatGeom, arMatMaterial);
  arTabletopMat.position.y = -0.012;
  arTabletopMat.visible = false;

  // ==========================================================
  // 2. BRIGHT CLASSROOM ROOM (Desktop & immersive-vr)
  // ==========================================================
  const roomGroup = new THREE.Group();
  roomGroup.name = 'classroom-room';

  // Light warm classroom floor
  const floorGeom = new THREE.PlaneGeometry(34, 34);
  floorGeom.rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshLambertMaterial({
    color: 0xede6da,
  });
  const floor = new THREE.Mesh(floorGeom, floorMat);
  floor.position.y = -3.65;
  roomGroup.add(floor);

  // Subtle pastel-cream classroom walls
  const wallMat = new THREE.MeshLambertMaterial({
    color: 0xf1f5f9,
  });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(34, 16), wallMat);
  backWall.position.set(0, 4.35, -13);
  roomGroup.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(34, 16), wallMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-15, 4.35, 0);
  roomGroup.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(34, 16), wallMat);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(15, 4.35, 0);
  roomGroup.add(rightWall);

  // Cheerful classroom whiteboard on the front wall (framed composite)
  const boardFrame = new THREE.Mesh(
    new THREE.BoxGeometry(8.4, 3.6, 0.14),
    new THREE.MeshLambertMaterial({ color: 0x0284c7 })
  );
  boardFrame.position.set(0, 3.2, -12.88);
  const boardSurface = new THREE.Mesh(
    new THREE.PlaneGeometry(7.9, 3.15),
    new THREE.MeshLambertMaterial({ color: 0xffffff })
  );
  boardSurface.position.set(0, 3.2, -12.79);
  roomGroup.add(boardFrame, boardSurface);

  // Sunlit classroom window on left wall
  const windowFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 4.2, 6.2),
    new THREE.MeshLambertMaterial({ color: 0xffffff })
  );
  windowFrame.position.set(-14.88, 3.6, -2.5);
  const windowSky = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 3.6),
    new THREE.MeshBasicMaterial({ color: 0xbae6fd })
  );
  windowSky.rotation.y = Math.PI / 2;
  windowSky.position.set(-14.78, 3.6, -2.5);
  roomGroup.add(windowFrame, windowSky);

  const desktopBg = new THREE.Color('#eaf4fc');
  const vrBg = new THREE.Color('#e0f2fe');

  function applyMode(mode: XrSessionMode, scene: THREE.Scene) {
    if (mode === 'immersive-ar') {
      scene.background = null;
      scene.fog = null;
      roomGroup.visible = false;
      deskGroup.visible = false;
      arTabletopMat.visible = true;
    } else if (mode === 'immersive-vr') {
      scene.background = vrBg;
      scene.fog = new THREE.Fog(0xe0f2fe, 14, 34);
      roomGroup.visible = true;
      deskGroup.visible = true;
      arTabletopMat.visible = false;
    } else {
      scene.background = desktopBg;
      scene.fog = new THREE.Fog(0xeaf4fc, 14, 34);
      roomGroup.visible = true;
      deskGroup.visible = true;
      arTabletopMat.visible = false;
    }
  }

  function dispose() {
    const clean = (root: THREE.Object3D) => {
      root.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
          else m.material.dispose();
        }
      });
    };
    clean(deskGroup);
    clean(roomGroup);
    clean(arTabletopMat);
    textures.forEach((t) => t.dispose());
  }

  return {
    deskGroup,
    roomGroup,
    arTabletopMat,
    applyMode,
    dispose,
  };
}
