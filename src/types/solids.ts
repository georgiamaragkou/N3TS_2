export type SolidId =
  | 'cube'
  | 'rectangular_prism'
  | 'square_pyramid'
  | 'triangular_pyramid'
  | 'cylinder'
  | 'cone';

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];

export interface PolyFaceNode {
  id: string;
  /** 2D polygon vertices in the face's own local XZ plane (x, z), ordered so edge (i -> i+1) has outward normal (edge x +Y). */
  vertices: Vec2[];
  /** Fill color hex for this face */
  color: string;
  /** Optional mark for the fixed base face */
  isBase?: boolean;
  /** Children hinged to edges of this face */
  children: PolyHingeChild[];
}

export interface PolyHingeChild {
  /** Edge index on parent face: segment parent.vertices[parentEdgeIndex] -> parent.vertices[(parentEdgeIndex + 1) % n] */
  parentEdgeIndex: number;
  /** Edge index on child face that attaches to parent's edge (opposite winding so child lies outside parent at t = 0) */
  childEdgeIndex: number;
  /** Target fold angle in radians when t = 1 (positive folds upward toward parent's +Y normal) */
  targetAngle: number;
  /** Child face subtree */
  face: PolyFaceNode;
}

export interface CylinderNetConfig {
  kind: 'cylinder';
  radius: number;
  height: number;
  /** 1.0 for exact circumference C = 2*PI*R; 0.65 for too-narrow invalid net */
  widthRatio: number;
  /** Two circular end caps */
  caps: Array<{
    id: string;
    /** 'north' (z = -H/2) or 'south' (z = +H/2) */
    edge: 'north' | 'south';
    /** Attachment offset along the rectangle width as fraction of full circumference C, e.g. 0, -0.28, +0.28 */
    offsetFraction: number;
    color: string;
  }>;
  wallColor: string;
}

export interface ConeNetConfig {
  kind: 'cone';
  baseRadius: number;
  slantHeight: number;
  /** 1.0 for exact full sector theta = 2*PI*R/L; 0.6 for too-small invalid sector */
  angleRatio: number;
  /** Where the base circle is attached */
  capAttachment:
    | {
        mode: 'arc';
        /** Fraction of half-sector angle in [-1, 1]; 0 = midpoint of curved arc */
        arcFraction: number;
      }
    | {
        mode: 'radial';
        /** Attached to straight right radial edge at rho = radialFraction * L */
        radialFraction: number;
      };
  sectorColor: string;
  capColor: string;
}

export type CurvedNetConfig = CylinderNetConfig | ConeNetConfig;

export interface NetDefinition {
  id: string;
  solidId: SolidId;
  /** Student-friendly neutral card label (does not spoil valid/invalid) */
  label: string;
  /** Short shape hint shown only after testing or subtly as pattern name */
  patternCode: string;
  isValid: boolean;
  /** Short Greek explanation of what happens for diagnostic clarity */
  diagnosticHint: string;
  geometry:
    | { type: 'polyhedron'; root: PolyFaceNode }
    | { type: 'curved'; config: CurvedNetConfig };
}

export interface SolidDefinition {
  id: SolidId;
  name: string;
  shortSubtitle: string;
  accentColor: string;
  cardBg: string;
  nets: NetDefinition[];
}

export type PredictionChoice = 'valid' | 'invalid';

export interface NetAttempt {
  prediction: PredictionChoice;
  completed: boolean;
  matchedPrediction: boolean;
}

export type XrSessionMode = 'desktop' | 'immersive-vr' | 'immersive-ar';
