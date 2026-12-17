import { useMemo } from 'react';
import {
  evaluateConeCapFrame,
  evaluateConeSectorPoint,
  evaluateCylinderCapFrame,
} from '../geometry/curvedData';
import { evaluatePolyhedronNet } from '../geometry/foldingMath';
import type { NetDefinition } from '../types/solids';

interface NetMiniDiagramProps {
  net: NetDefinition;
}

/**
 * Renders an exact, crisp 2D SVG top-down schematic of any net at t = 0 directly from its mathematical geometry.
 */
export function NetMiniDiagram({ net }: NetMiniDiagramProps) {
  const svgData = useMemo(() => {
    if (net.geometry.type === 'polyhedron') {
      const faces = evaluatePolyhedronNet(net.geometry.root, 0);
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;

      const polygons = faces.map((f) => {
        for (const v of f.worldVertices) {
          if (v[0] < minX) minX = v[0];
          if (v[0] > maxX) maxX = v[0];
          if (v[2] < minZ) minZ = v[2];
          if (v[2] > maxZ) maxZ = v[2];
        }
        return {
          id: f.id,
          color: f.color,
          isBase: f.isBase,
          cx: f.centroid[0],
          cz: f.centroid[2],
          points: f.worldVertices.map((v) => `${v[0].toFixed(3)},${v[2].toFixed(3)}`).join(' '),
        };
      });

      const pad = 0.28;
      const w = Math.max(0.5, maxX - minX + pad * 2);
      const h = Math.max(0.5, maxZ - minZ + pad * 2);
      return {
        kind: 'poly' as const,
        viewBox: `${(minX - pad).toFixed(3)} ${(minZ - pad).toFixed(3)} ${w.toFixed(3)} ${h.toFixed(3)}`,
        polygons,
      };
    }

    const cfg = net.geometry.config;
    if (cfg.kind === 'cylinder') {
      const C = 2 * Math.PI * cfg.radius;
      const rectW = cfg.widthRatio * C;
      const rectH = cfg.height;
      const caps = cfg.caps.map((cap, idx) => {
        const frame = evaluateCylinderCapFrame(cfg, idx, 0);
        return {
          id: cap.id,
          cx: frame.center[0],
          cz: frame.center[2],
          r: cfg.radius,
          color: cap.color,
        };
      });

      let minX = -rectW / 2;
      let maxX = rectW / 2;
      let minZ = -rectH / 2;
      let maxZ = rectH / 2;
      for (const c of caps) {
        minX = Math.min(minX, c.cx - c.r);
        maxX = Math.max(maxX, c.cx + c.r);
        minZ = Math.min(minZ, c.cz - c.r);
        maxZ = Math.max(maxZ, c.cz + c.r);
      }
      const pad = 0.25;
      return {
        kind: 'cylinder' as const,
        viewBox: `${(minX - pad).toFixed(3)} ${(minZ - pad).toFixed(3)} ${(maxX - minX + pad * 2).toFixed(3)} ${(maxZ - minZ + pad * 2).toFixed(3)}`,
        rectX: -rectW / 2,
        rectZ: -rectH / 2,
        rectW,
        rectH,
        wallColor: cfg.wallColor,
        caps,
      };
    }

    // Cone schematic
    const R = cfg.baseRadius;
    const L = cfg.slantHeight;
    const thetaFull = (2 * Math.PI * R) / L;
    const thetaActual = thetaFull * cfg.angleRatio;
    const segs = 20;
    const pts: Array<[number, number]> = [];
    const apex = evaluateConeSectorPoint(cfg, 0, 0, 0);
    pts.push([apex[0], apex[2]]);
    for (let i = 0; i <= segs; i++) {
      const a = -thetaActual / 2 + (thetaActual * i) / segs;
      const p = evaluateConeSectorPoint(cfg, L, a, 0);
      pts.push([p[0], p[2]]);
    }
    const capFrame = evaluateConeCapFrame(cfg, 0);
    const starP = evaluateConeSectorPoint(cfg, L * 0.55, 0, 0);

    let minX = capFrame.center[0] - R;
    let maxX = capFrame.center[0] + R;
    let minZ = capFrame.center[2] - R;
    let maxZ = capFrame.center[2] + R;
    for (const [x, z] of pts) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    const pad = 0.25;
    return {
      kind: 'cone' as const,
      viewBox: `${(minX - pad).toFixed(3)} ${(minZ - pad).toFixed(3)} ${(maxX - minX + pad * 2).toFixed(3)} ${(maxZ - minZ + pad * 2).toFixed(3)}`,
      sectorPoints: pts.map(([x, z]) => `${x.toFixed(3)},${z.toFixed(3)}`).join(' '),
      sectorColor: cfg.sectorColor,
      capX: capFrame.center[0],
      capZ: capFrame.center[2],
      capR: R,
      capColor: cfg.capColor,
      starX: starP[0],
      starZ: starP[2],
    };
  }, [net]);

  return (
    <svg
      viewBox={svgData.viewBox}
      className="w-full h-14 max-w-[116px] mx-auto block"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      {svgData.kind === 'poly' &&
        svgData.polygons.map((poly) => (
          <g key={poly.id}>
            <polygon
              points={poly.points}
              fill={poly.color}
              stroke="#1e293b"
              strokeWidth="0.065"
              strokeLinejoin="round"
            />
            {poly.isBase && (
              <circle
                cx={poly.cx}
                cy={poly.cz}
                r="0.16"
                fill="#fbbf24"
                stroke="#78350f"
                strokeWidth="0.045"
              />
            )}
          </g>
        ))}

      {svgData.kind === 'cylinder' && (
        <>
          <rect
            x={svgData.rectX}
            y={svgData.rectZ}
            width={svgData.rectW}
            height={svgData.rectH}
            fill={svgData.wallColor}
            stroke="#1e293b"
            strokeWidth="0.075"
          />
          {svgData.caps.map((c) => (
            <circle
              key={c.id}
              cx={c.cx}
              cy={c.cz}
              r={c.r}
              fill={c.color}
              stroke="#1e293b"
              strokeWidth="0.075"
            />
          ))}
          <circle cx={0} cy={0} r="0.16" fill="#fbbf24" stroke="#78350f" strokeWidth="0.045" />
        </>
      )}

      {svgData.kind === 'cone' && (
        <>
          <polygon
            points={svgData.sectorPoints}
            fill={svgData.sectorColor}
            stroke="#1e293b"
            strokeWidth="0.075"
            strokeLinejoin="round"
          />
          <circle
            cx={svgData.capX}
            cy={svgData.capZ}
            r={svgData.capR}
            fill={svgData.capColor}
            stroke="#1e293b"
            strokeWidth="0.075"
          />
          <circle
            cx={svgData.starX}
            cy={svgData.starZ}
            r="0.16"
            fill="#fbbf24"
            stroke="#78350f"
            strokeWidth="0.045"
          />
        </>
      )}
    </svg>
  );
}
