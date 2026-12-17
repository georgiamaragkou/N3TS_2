import { useEffect, useRef } from 'react';
import type { SolidId } from '../types/solids';

interface SolidPreview3DProps {
  solidId: SolidId;
  accentColor: string;
}

type P3 = [number, number, number];
interface FaceDef {
  verts: number[];
  fill: string;
}

interface PreviewMesh {
  vertices: P3[];
  faces: FaceDef[];
  edges: Array<[number, number]>;
}

function buildPreviewMesh(solidId: SolidId): PreviewMesh {
  if (solidId === 'cube') {
    const s = 0.85;
    const vertices: P3[] = [
      [-s, -s, -s], [s, -s, -s], [s, s, -s], [-s, s, -s],
      [-s, -s, s],  [s, -s, s],  [s, s, s],  [-s, s, s],
    ];
    const faces: FaceDef[] = [
      { verts: [4, 5, 6, 7], fill: '#38bdf8' },
      { verts: [1, 0, 3, 2], fill: '#0ea5e9' },
      { verts: [3, 7, 6, 2], fill: '#7dd3fc' },
      { verts: [0, 1, 5, 4], fill: '#0284c7' },
      { verts: [5, 1, 2, 6], fill: '#60a5fa' },
      { verts: [0, 4, 7, 3], fill: '#93c5fd' },
    ];
    const edges: Array<[number, number]> = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    return { vertices, faces, edges };
  }

  if (solidId === 'rectangular_prism') {
    const x = 1.15;
    const y = 0.56;
    const z = 0.72;
    const vertices: P3[] = [
      [-x, -y, -z], [x, -y, -z], [x, y, -z], [-x, y, -z],
      [-x, -y, z],  [x, -y, z],  [x, y, z],  [-x, y, z],
    ];
    const faces: FaceDef[] = [
      { verts: [4, 5, 6, 7], fill: '#34d399' },
      { verts: [1, 0, 3, 2], fill: '#10b981' },
      { verts: [3, 7, 6, 2], fill: '#6ee7b7' },
      { verts: [0, 1, 5, 4], fill: '#059669' },
      { verts: [5, 1, 2, 6], fill: '#2dd4bf' },
      { verts: [0, 4, 7, 3], fill: '#5eead4' },
    ];
    const edges: Array<[number, number]> = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    return { vertices, faces, edges };
  }

  if (solidId === 'square_pyramid') {
    const s = 0.92;
    const vertices: P3[] = [
      [-s, -0.68, -s],
      [s, -0.68, -s],
      [s, -0.68, s],
      [-s, -0.68, s],
      [0, 0.95, 0],
    ];
    const faces: FaceDef[] = [
      { verts: [0, 1, 2, 3], fill: '#d97706' },
      { verts: [3, 2, 4], fill: '#fbbf24' },
      { verts: [2, 1, 4], fill: '#f59e0b' },
      { verts: [1, 0, 4], fill: '#fcd34d' },
      { verts: [0, 3, 4], fill: '#fb923c' },
    ];
    const edges: Array<[number, number]> = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [0, 4], [1, 4], [2, 4], [3, 4],
    ];
    return { vertices, faces, edges };
  }

  if (solidId === 'triangular_pyramid') {
    const r = 1.05;
    const vertices: P3[] = [
      [0, 0.92, 0],
      [r * Math.cos(0), -0.68, r * Math.sin(0)],
      [r * Math.cos((2 * Math.PI) / 3), -0.68, r * Math.sin((2 * Math.PI) / 3)],
      [r * Math.cos((4 * Math.PI) / 3), -0.68, r * Math.sin((4 * Math.PI) / 3)],
    ];
    const faces: FaceDef[] = [
      { verts: [1, 2, 3], fill: '#6d28d9' },
      { verts: [1, 0, 2], fill: '#a78bfa' },
      { verts: [2, 0, 3], fill: '#8b5cf6' },
      { verts: [3, 0, 1], fill: '#c4b5fd' },
    ];
    const edges: Array<[number, number]> = [
      [0, 1], [0, 2], [0, 3],
      [1, 2], [2, 3], [3, 1],
    ];
    return { vertices, faces, edges };
  }

  if (solidId === 'cylinder') {
    const segs = 16;
    const r = 0.72;
    const h = 0.88;
    const vertices: P3[] = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      vertices.push([Math.cos(a) * r, h, Math.sin(a) * r]);
    }
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      vertices.push([Math.cos(a) * r, -h, Math.sin(a) * r]);
    }
    const faces: FaceDef[] = [];
    const edges: Array<[number, number]> = [];
    const topVerts: number[] = [];
    const botVerts: number[] = [];
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      topVerts.push(i);
      botVerts.unshift(segs + i);
      faces.push({
        verts: [i, next, segs + next, segs + i],
        fill: i % 2 === 0 ? '#22d3ee' : '#06b6d4',
      });
      edges.push([i, next], [segs + i, segs + next]);
    }
    faces.push({ verts: topVerts, fill: '#67e8f9' });
    faces.push({ verts: botVerts, fill: '#0891b2' });
    return { vertices, faces, edges };
  }

  // Cone
  const segs = 16;
  const r = 0.85;
  const vertices: P3[] = [[0, 1.0, 0]]; // 0: apex
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    vertices.push([Math.cos(a) * r, -0.78, Math.sin(a) * r]);
  }
  const faces: FaceDef[] = [];
  const edges: Array<[number, number]> = [];
  const baseVerts: number[] = [];
  for (let i = 0; i < segs; i++) {
    const cur = i + 1;
    const next = ((i + 1) % segs) + 1;
    baseVerts.unshift(cur);
    faces.push({
      verts: [0, next, cur],
      fill: i % 2 === 0 ? '#f472b6' : '#ec4899',
    });
    edges.push([cur, next]);
  }
  faces.push({ verts: baseVerts, fill: '#fbbf24' });
  return { vertices, faces, edges };
}

/**
 * Lightweight, high-FPS rotating 3D preview icon using 2D Canvas projection (zero extra WebGL contexts).
 */
export function SolidPreview3D({ solidId, accentColor }: SolidPreview3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const mesh = buildPreviewMesh(solidId);
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let angle = 0.55;
    const tiltX = 0.42;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const cosY = Math.cos(angle);
      const sinY = Math.sin(angle);
      const cosX = Math.cos(tiltX);
      const sinX = Math.sin(tiltX);

      // Transform vertices
      const transformed = mesh.vertices.map(([vx, vy, vz]) => {
        const rx = vx * cosY - vz * sinY;
        const rz1 = vx * sinY + vz * cosY;
        const ry = vy * cosX - rz1 * sinX;
        const rz = vy * sinX + rz1 * cosX;
        const persp = 4.2 / (4.2 - rz);
        const scale = w * 0.27;
        return {
          x: w / 2 + rx * scale * persp,
          y: h / 2 - ry * scale * persp,
          z: rz,
        };
      });

      // Painter's algorithm sort by average z (back to front)
      const sortedFaces = mesh.faces
        .map((face) => {
          const avgZ =
            face.verts.reduce((acc, idx) => acc + transformed[idx].z, 0) /
            face.verts.length;
          return { face, avgZ };
        })
        .sort((a, b) => a.avgZ - b.avgZ);

      const isCurved = solidId === 'cylinder' || solidId === 'cone';
      for (const { face } of sortedFaces) {
        const pts = face.verts.map((idx) => transformed[idx]);
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.closePath();
        ctx.fillStyle = face.fill;
        ctx.globalAlpha = 0.92;
        ctx.fill();
        ctx.globalAlpha = 1;
        if (!isCurved || face.verts.length > 4) {
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 1.4;
          ctx.lineJoin = 'round';
          ctx.stroke();
        }
      }

      if (isCurved) {
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.4;
        for (const [a, b] of mesh.edges) {
          ctx.beginPath();
          ctx.moveTo(transformed[a].x, transformed[a].y);
          ctx.lineTo(transformed[b].x, transformed[b].y);
          ctx.stroke();
        }
      }

      // Crisp silhouette accent ring underneath
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.86, w * 0.26, h * 0.05, 0, 0, Math.PI * 2);
      ctx.fillStyle = `${accentColor}22`;
      ctx.fill();
    };

    draw();

    if (!reducedMotion) {
      let last = performance.now();
      const tick = (now: number) => {
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        angle += dt * 0.75;
        draw();
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [solidId, accentColor]);

  return (
    <canvas
      ref={canvasRef}
      width={168}
      height={132}
      aria-hidden="true"
      className="w-[140px] h-[110px] block mx-auto"
    />
  );
}
