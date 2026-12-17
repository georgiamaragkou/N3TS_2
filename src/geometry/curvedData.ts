import type {
  ConeNetConfig,
  CylinderNetConfig,
  NetDefinition,
  SolidDefinition,
  Vec3,
} from '../types/solids';

// ============================================================
// 5. ΚΥΛΙΝΔΡΟΣ (Cylinder: R = 0.55, H = 1.2, C = 2*PI*R)
// ============================================================
const CYL_R = 0.55;
const CYL_H = 1.2;

const cylValid1: NetDefinition = {
  id: 'cyl-v1',
  solidId: 'cylinder',
  label: 'Ανάπτυγμα 1',
  patternCode: 'Κύκλοι στο κέντρο',
  isValid: true,
  diagnosticHint: 'Το ορθογώνιο τυλίγεται ακριβώς γύρω από τους δύο κύκλους και κλείνει τον κύλινδρο.',
  geometry: {
    type: 'curved',
    config: {
      kind: 'cylinder',
      radius: CYL_R,
      height: CYL_H,
      widthRatio: 1.0,
      wallColor: '#38bdf8',
      caps: [
        { id: 'cap-north', edge: 'north', offsetFraction: 0, color: '#fb923c' },
        { id: 'cap-south', edge: 'south', offsetFraction: 0, color: '#34d399' },
      ],
    },
  },
};

const cylValid2: NetDefinition = {
  id: 'cyl-v2',
  solidId: 'cylinder',
  label: 'Ανάπτυγμα 3',
  patternCode: 'Κύκλοι στις άκρες',
  isValid: true,
  diagnosticHint: 'Ακόμα κι αν οι κύκλοι ακουμπούν πιο αριστερά ή δεξιά, κλείνουν πάλι τέλεια τις βάσεις!',
  geometry: {
    type: 'curved',
    config: {
      kind: 'cylinder',
      radius: CYL_R,
      height: CYL_H,
      widthRatio: 1.0,
      wallColor: '#38bdf8',
      caps: [
        { id: 'cap-north', edge: 'north', offsetFraction: -0.32, color: '#fb923c' },
        { id: 'cap-south', edge: 'south', offsetFraction: 0.32, color: '#34d399' },
      ],
    },
  },
};

const cylInvalid1: NetDefinition = {
  id: 'cyl-i1',
  solidId: 'cylinder',
  label: 'Ανάπτυγμα 2',
  patternCode: 'Και οι 2 κύκλοι στην ίδια πλευρά',
  isValid: false,
  diagnosticHint: 'Και οι δύο κύκλοι διπλώνουν στην ίδια πλευρά και πέφτουν ο ένας πάνω στον άλλον, αφήνοντας την άλλη βάση ανοιχτή.',
  geometry: {
    type: 'curved',
    config: {
      kind: 'cylinder',
      radius: CYL_R,
      height: CYL_H,
      widthRatio: 1.0,
      wallColor: '#38bdf8',
      caps: [
        { id: 'cap-north-1', edge: 'north', offsetFraction: -0.22, color: '#fb923c' },
        { id: 'cap-north-2', edge: 'north', offsetFraction: 0.22, color: '#f472b6' },
      ],
    },
  },
};

const cylInvalid2: NetDefinition = {
  id: 'cyl-i2',
  solidId: 'cylinder',
  label: 'Ανάπτυγμα 4',
  patternCode: 'Πολύ στενό ορθογώνιο',
  isValid: false,
  diagnosticHint: 'Το ορθογώνιο είναι πιο μικρό από την περίμετρο του κύκλου και αφήνει ένα μεγάλο άνοιγμα.',
  geometry: {
    type: 'curved',
    config: {
      kind: 'cylinder',
      radius: CYL_R,
      height: CYL_H,
      widthRatio: 0.65,
      wallColor: '#38bdf8',
      caps: [
        { id: 'cap-north', edge: 'north', offsetFraction: 0, color: '#fb923c' },
        { id: 'cap-south', edge: 'south', offsetFraction: 0, color: '#34d399' },
      ],
    },
  },
};

// ============================================================
// 6. ΚΩΝΟΣ (Cone: R = 0.65, L = 1.4, theta = 2*PI*R/L)
// ============================================================
const CONE_R = 0.65;
const CONE_L = 1.4;

const coneValid1: NetDefinition = {
  id: 'cone-v1',
  solidId: 'cone',
  label: 'Ανάπτυγμα 1',
  patternCode: 'Κύκλος στο κέντρο του τόξου',
  isValid: true,
  diagnosticHint: 'Ο κυκλικός τομέας τυλίγεται γύρω από τη βάση και κλείνει σωστά τον κώνο.',
  geometry: {
    type: 'curved',
    config: {
      kind: 'cone',
      baseRadius: CONE_R,
      slantHeight: CONE_L,
      angleRatio: 1.0,
      capAttachment: { mode: 'arc', arcFraction: 0 },
      sectorColor: '#f472b6',
      capColor: '#fbbf24',
    },
  },
};

const coneValid2: NetDefinition = {
  id: 'cone-v2',
  solidId: 'cone',
  label: 'Ανάπτυγμα 4',
  patternCode: 'Κύκλος κοντά στην άκρη του τόξου',
  isValid: true,
  diagnosticHint: 'Ο κύκλος ακουμπά στο καμπύλο τόξο και διπλώνει ακριβώς στη βάση του κώνου!',
  geometry: {
    type: 'curved',
    config: {
      kind: 'cone',
      baseRadius: CONE_R,
      slantHeight: CONE_L,
      angleRatio: 1.0,
      capAttachment: { mode: 'arc', arcFraction: 0.68 },
      sectorColor: '#f472b6',
      capColor: '#fbbf24',
    },
  },
};

const coneInvalid1: NetDefinition = {
  id: 'cone-i1',
  solidId: 'cone',
  label: 'Ανάπτυγμα 2',
  patternCode: 'Κύκλος στην ευθεία πλευρά',
  isValid: false,
  diagnosticHint: 'Ο κύκλος είναι κολλημένος στην ευθεία ακμή αντί στο τόξο, οπότε συγκρούεται με το πλάι και η βάση μένει ανοιχτή.',
  geometry: {
    type: 'curved',
    config: {
      kind: 'cone',
      baseRadius: CONE_R,
      slantHeight: CONE_L,
      angleRatio: 1.0,
      capAttachment: { mode: 'radial', radialFraction: 0.55 },
      sectorColor: '#f472b6',
      capColor: '#fbbf24',
    },
  },
};

const coneInvalid2: NetDefinition = {
  id: 'cone-i2',
  solidId: 'cone',
  label: 'Ανάπτυγμα 3',
  patternCode: 'Μικρή γωνία τομέα',
  isValid: false,
  diagnosticHint: 'Ο κυκλικός τομέας είναι πολύ μικρός και αφήνει ένα μεγάλο άνοιγμα στο πλάι του κώνου.',
  geometry: {
    type: 'curved',
    config: {
      kind: 'cone',
      baseRadius: CONE_R,
      slantHeight: CONE_L,
      angleRatio: 0.6,
      capAttachment: { mode: 'arc', arcFraction: 0 },
      sectorColor: '#f472b6',
      capColor: '#fbbf24',
    },
  },
};

export const CURVED_SOLIDS: SolidDefinition[] = [
  {
    id: 'cylinder',
    name: 'Κύλινδρος',
    shortSubtitle: '1 ορθογώνιο + 2 κύκλοι',
    accentColor: '#0891b2',
    cardBg: '#ecfeff',
    nets: [cylValid1, cylInvalid1, cylValid2, cylInvalid2],
  },
  {
    id: 'cone',
    name: 'Κώνος',
    shortSubtitle: '1 κυκλικός τομέας + 1 κύκλος',
    accentColor: '#db2777',
    cardBg: '#fdf2f8',
    nets: [coneValid1, coneInvalid1, coneInvalid2, coneValid2],
  },
];

// ============================================================
// PURE CURVED SURFACE DEFORMATION MATH
// ============================================================

/**
 * Evaluate a 3D point on the folding cylinder rectangle at flat coord (s, z) and progress t in [0, 1].
 * s in [-width/2, +width/2], z in [-height/2, +height/2].
 */
export function evaluateCylinderWallPoint(
  config: CylinderNetConfig,
  s: number,
  z: number,
  t: number
): Vec3 {
  const clampedT = Math.max(0, Math.min(1, t));
  if (clampedT < 1e-4) {
    return [s, 0, z];
  }
  const r = config.radius / clampedT;
  const phi = (s * clampedT) / config.radius;
  const x = r * Math.sin(phi);
  const y = r * (1 - Math.cos(phi));
  return [x, y, z];
}

export interface CapFrame {
  /** Center of the circular disc in world 3D space */
  center: Vec3;
  /** Orthonormal basis vectors (uAxis, vAxis) spanning the disc plane, and normal */
  uAxis: Vec3;
  vAxis: Vec3;
  normal: Vec3;
  /** Attachment point on the curved rim */
  attachPoint: Vec3;
}

/**
 * Evaluate exact 3D position and orientation of a cylinder circular cap at progress t.
 */
export function evaluateCylinderCapFrame(
  config: CylinderNetConfig,
  capIndex: number,
  t: number
): CapFrame {
  const clampedT = Math.max(0, Math.min(1, t));
  const cap = config.caps[capIndex];
  const C = 2 * Math.PI * config.radius;
  const sCap = cap.offsetFraction * C;
  const zEdge = cap.edge === 'north' ? -config.height / 2 : config.height / 2;
  const outSign = cap.edge === 'north' ? -1 : 1;

  const attachPoint = evaluateCylinderWallPoint(config, sCap, zEdge, clampedT);
  const phi = (sCap * clampedT) / config.radius;

  // Tangent along the rectangle rim at sCap
  const uAxis: Vec3 = [Math.cos(phi), Math.sin(phi), 0];
  // Inward surface normal of cylinder wall at sCap
  const nIn: Vec3 = [-Math.sin(phi), Math.cos(phi), 0];
  // Flat outward direction of cap (along Z)
  const outZ: Vec3 = [0, 0, outSign];

  // Hinge angle: 0 at t=0 -> 90° at t=1
  const angle = clampedT * (Math.PI / 2);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  // Direction from attachPoint to cap center: rotates from outZ toward nIn
  const vAxis: Vec3 = [
    outZ[0] * cosA + nIn[0] * sinA,
    outZ[1] * cosA + nIn[1] * sinA,
    outZ[2] * cosA + nIn[2] * sinA,
  ];

  // Normal of cap disc (cross product uAxis x vAxis)
  const normal: Vec3 = [
    uAxis[1] * vAxis[2] - uAxis[2] * vAxis[1],
    uAxis[2] * vAxis[0] - uAxis[0] * vAxis[2],
    uAxis[0] * vAxis[1] - uAxis[1] * vAxis[0],
  ];

  const center: Vec3 = [
    attachPoint[0] + config.radius * vAxis[0],
    attachPoint[1] + config.radius * vAxis[1],
    attachPoint[2] + config.radius * vAxis[2],
  ];

  return { center, uAxis, vAxis, normal, attachPoint };
}

/**
 * Evaluate a 3D point on the folding cone circular sector at flat polar coord (rho, alpha) and progress t.
 * Apex sits at (0, 0, zApexOffset) so the sector is nicely centered on the desk.
 * rho in [0, L], alpha in [-theta/2, +theta/2].
 */
export function getConeApexZOffset(config: ConeNetConfig): number {
  return -config.slantHeight * 0.45;
}

export function evaluateConeSectorPoint(
  config: ConeNetConfig,
  rho: number,
  alpha: number,
  t: number
): Vec3 {
  const clampedT = Math.max(0, Math.min(1, t));
  const R = config.baseRadius;
  const L = config.slantHeight;
  const zOffset = getConeApexZOffset(config);

  const w = 1 + clampedT * (L / R - 1);
  const sinG = 1 / w;
  const cosG = Math.sqrt(Math.max(0, 1 - sinG * sinG));
  const phi = alpha * w;

  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);

  const x = rho * sinG * sinP;
  const y = rho * sinG * cosG * (1 - cosP);
  const z = rho * (cosG * cosG + sinG * sinG * cosP) + zOffset;

  return [x, y, z];
}

/**
 * Evaluate exact 3D position and orientation of the cone base circle at progress t.
 */
export function evaluateConeCapFrame(config: ConeNetConfig, t: number): CapFrame {
  const clampedT = Math.max(0, Math.min(1, t));
  const R = config.baseRadius;
  const L = config.slantHeight;
  const thetaFull = (2 * Math.PI * R) / L;
  const thetaActual = thetaFull * config.angleRatio;

  const w = 1 + clampedT * (L / R - 1);
  const sinG = 1 / w;
  const cosG = Math.sqrt(Math.max(0, 1 - sinG * sinG));

  // Basis of the rolling cone at progress t:
  // A_axis = (0, sinG, cosG)
  // E1     = (0, -cosG, sinG)
  // E2     = (1, 0, 0)
  if (config.capAttachment.mode === 'arc') {
    const alphaCap = config.capAttachment.arcFraction * (thetaActual / 2);
    const phi = alphaCap * w;
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);

    const attachPoint = evaluateConeSectorPoint(config, L, alphaCap, clampedT);

    // Radial vector in cone cross-section: C_dir = cosP * E1 + sinP * E2
    const cDir: Vec3 = [sinP, -cosG * cosP, sinG * cosP];
    // Rim tangent (hinge axis): T_rim = -sinP * E1 + cosP * E2
    const uAxis: Vec3 = [cosP, cosG * sinP, -sinG * sinP];
    // Outward generator unit vector: G_out = cosG * A_axis + sinG * cDir
    const gOut: Vec3 = [
      sinG * cDir[0],
      cosG * sinG + sinG * cDir[1],
      cosG * cosG + sinG * cDir[2],
    ];
    // Inward cone surface normal: N_in = sinG * A_axis - cosG * cDir
    const nIn: Vec3 = [
      -cosG * cDir[0],
      sinG * sinG - cosG * cDir[1],
      sinG * cosG - cosG * cDir[2],
    ];

    const beta = Math.asin(R / L);
    const hingeAngle = clampedT * (Math.PI / 2 + beta);
    const cosA = Math.cos(hingeAngle);
    const sinA = Math.sin(hingeAngle);

    // Direction from attachPoint to disc center rotates from gOut toward nIn by hingeAngle
    const vAxis: Vec3 = [
      gOut[0] * cosA + nIn[0] * sinA,
      gOut[1] * cosA + nIn[1] * sinA,
      gOut[2] * cosA + nIn[2] * sinA,
    ];

    const normal: Vec3 = [
      uAxis[1] * vAxis[2] - uAxis[2] * vAxis[1],
      uAxis[2] * vAxis[0] - uAxis[0] * vAxis[2],
      uAxis[0] * vAxis[1] - uAxis[1] * vAxis[0],
    ];

    const center: Vec3 = [
      attachPoint[0] + R * vAxis[0],
      attachPoint[1] + R * vAxis[1],
      attachPoint[2] + R * vAxis[2],
    ];

    return { center, uAxis, vAxis, normal, attachPoint };
  }

  // Invalid mode: 'radial' — circle attached to the right straight radial edge (alpha = +thetaActual / 2)
  const alphaEdge = thetaActual / 2;
  const rhoAttach = config.capAttachment.radialFraction * L;
  const phi = alphaEdge * w;
  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);

  const attachPoint = evaluateConeSectorPoint(config, rhoAttach, alphaEdge, clampedT);

  const cDir: Vec3 = [sinP, -cosG * cosP, sinG * cosP];
  // Generator direction (hinge axis along the straight radial edge)
  const gOut: Vec3 = [
    sinG * cDir[0],
    cosG * sinG + sinG * cDir[1],
    cosG * cosG + sinG * cDir[2],
  ];
  // Outward perpendicular in sector plane (tangent to rim at +alphaEdge)
  const tRim: Vec3 = [cosP, cosG * sinP, -sinG * sinP];
  // Inward surface normal
  const nIn: Vec3 = [
    -cosG * cDir[0],
    sinG * sinG - cosG * cDir[1],
    sinG * cosG - cosG * cDir[2],
  ];

  // Fold inward by 90° around the radial edge -> swings into the cone wall!
  const hingeAngle = clampedT * (Math.PI / 2);
  const cosA = Math.cos(hingeAngle);
  const sinA = Math.sin(hingeAngle);

  const vAxis: Vec3 = [
    tRim[0] * cosA + nIn[0] * sinA,
    tRim[1] * cosA + nIn[1] * sinA,
    tRim[2] * cosA + nIn[2] * sinA,
  ];
  const uAxis: Vec3 = gOut;
  const normal: Vec3 = [
    uAxis[1] * vAxis[2] - uAxis[2] * vAxis[1],
    uAxis[2] * vAxis[0] - uAxis[0] * vAxis[2],
    uAxis[0] * vAxis[1] - uAxis[1] * vAxis[0],
  ];

  const center: Vec3 = [
    attachPoint[0] + R * vAxis[0],
    attachPoint[1] + R * vAxis[1],
    attachPoint[2] + R * vAxis[2],
  ];

  return { center, uAxis, vAxis, normal, attachPoint };
}
