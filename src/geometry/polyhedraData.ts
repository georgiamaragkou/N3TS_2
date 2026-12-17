import type { NetDefinition, PolyFaceNode, SolidDefinition, Vec2 } from '../types/solids';

const DEG = Math.PI / 180;

/**
 * Helper: rectangle centered at (0,0) in local (x, z) plane.
 * Winding: SW -> SE -> NE -> NW
 * Edges:
 *   0: South (z = +d/2, length w)
 *   1: East  (x = +w/2, length d)
 *   2: North (z = -d/2, length w)
 *   3: West  (x = -w/2, length d)
 */
export function rectVerts(w: number, d: number): Vec2[] {
  const hw = w / 2;
  const hd = d / 2;
  return [
    [-hw, hd],  // 0: SW
    [hw, hd],   // 1: SE
    [hw, -hd],  // 2: NE
    [-hw, -hd], // 3: NW
  ];
}

/**
 * Helper: isosceles triangle with base of length `base` along South edge (z = 0)
 * and apex at (0, -height) in local (x, z) plane.
 * Winding: SW -> SE -> Apex
 * Edges:
 *   0: Base  (SW -> SE, outward +Z, length = base)
 *   1: Right (SE -> Apex, outward +X/-Z, length = sqrt((base/2)^2 + height^2))
 *   2: Left  (Apex -> SW, outward -X/-Z, length = sqrt((base/2)^2 + height^2))
 */
export function isoTriangleVerts(base: number, height: number): Vec2[] {
  return [
    [-base / 2, 0], // 0: SW
    [base / 2, 0],  // 1: SE
    [0, -height],   // 2: Apex
  ];
}

/**
 * Helper: equilateral triangle centered at centroid (0,0) of side `s`.
 * Winding: SW -> SE -> North Apex
 * Edges:
 *   0: South (SW -> SE)
 *   1: Right (SE -> Apex)
 *   2: Left  (Apex -> SW)
 */
export function eqTriangleVerts(s: number): Vec2[] {
  const h = (s * Math.sqrt(3)) / 2;
  const zBase = h / 3;
  const zApex = (-2 * h) / 3;
  return [
    [-s / 2, zBase], // 0: SW
    [s / 2, zBase],  // 1: SE
    [0, zApex],      // 2: North Apex
  ];
}

// Vibrant, cheerful, high-contrast child-friendly face palettes
const CUBE_COLORS = ['#38bdf8', '#fb923c', '#34d399', '#a78bfa', '#f472b6', '#fbbf24'];
const PRISM_COLORS = ['#60a5fa', '#34d399', '#fbbf24', '#f472b6', '#a78bfa', '#fb923c'];
const SQ_PYR_COLORS = ['#fbbf24', '#38bdf8', '#34d399', '#fb923c', '#f472b6'];
const TETRA_COLORS = ['#34d399', '#38bdf8', '#fb923c', '#a78bfa'];

function sq(id: string, color: string, isBase = false, children: PolyFaceNode['children'] = []): PolyFaceNode {
  return {
    id,
    vertices: rectVerts(1, 1),
    color,
    isBase,
    children,
  };
}

// ============================================================
// 1. ΚΥΒΟΣ (Cube: s = 1, targetAngle = 90°)
// ============================================================
const R90 = 90 * DEG;

const cubeValid1: NetDefinition = {
  id: 'cube-v1',
  solidId: 'cube',
  label: 'Ανάπτυγμα 1',
  patternCode: 'Σταυρός 1-4-1',
  isValid: true,
  diagnosticHint: 'Οι 6 τετράγωνες έδρες κλείνουν ακριβώς χωρίς να πέφτει καμία πάνω σε άλλη.',
  geometry: {
    type: 'polyhedron',
    root: sq('base', CUBE_COLORS[0], true, [
      // North (0,1)
      { parentEdgeIndex: 2, childEdgeIndex: 0, targetAngle: R90, face: sq('north', CUBE_COLORS[1]) },
      // South (0,-1)
      { parentEdgeIndex: 0, childEdgeIndex: 2, targetAngle: R90, face: sq('south', CUBE_COLORS[2]) },
      // West (-1,0)
      { parentEdgeIndex: 3, childEdgeIndex: 1, targetAngle: R90, face: sq('west', CUBE_COLORS[3]) },
      // East (1,0) -> East-East (2,0)
      {
        parentEdgeIndex: 1,
        childEdgeIndex: 3,
        targetAngle: R90,
        face: sq('east', CUBE_COLORS[4], false, [
          { parentEdgeIndex: 1, childEdgeIndex: 3, targetAngle: R90, face: sq('top', CUBE_COLORS[5]) },
        ]),
      },
    ]),
  },
};

const cubeValid2: NetDefinition = {
  id: 'cube-v2',
  solidId: 'cube',
  label: 'Ανάπτυγμα 3',
  patternCode: 'Σκάλα 2-2-2',
  isValid: true,
  diagnosticHint: 'Η σκάλα 2-2-2 διπλώνει διαδοχικά και καλύπτει και τις 6 πλευρές του κύβου.',
  geometry: {
    type: 'polyhedron',
    // True 2-2-2 staircase: (-2,1), (-1,1) | (-1,0), (0,0) | (0,-1), (1,-1)
    root: sq('base', CUBE_COLORS[0], true, [
      // West (-1,0) -> North-West (-1,1) -> (-2,1)
      {
        parentEdgeIndex: 3,
        childEdgeIndex: 1,
        targetAngle: R90,
        face: sq('west', CUBE_COLORS[3], false, [
          {
            parentEdgeIndex: 2,
            childEdgeIndex: 0,
            targetAngle: R90,
            face: sq('nw', CUBE_COLORS[1], false, [
              { parentEdgeIndex: 3, childEdgeIndex: 1, targetAngle: R90, face: sq('top', CUBE_COLORS[5]) },
            ]),
          },
        ]),
      },
      // South (0,-1) -> South-East (1,-1)
      {
        parentEdgeIndex: 0,
        childEdgeIndex: 2,
        targetAngle: R90,
        face: sq('south', CUBE_COLORS[2], false, [
          { parentEdgeIndex: 1, childEdgeIndex: 3, targetAngle: R90, face: sq('se', CUBE_COLORS[4]) },
        ]),
      },
    ]),
  },
};

const cubeInvalid1: NetDefinition = {
  id: 'cube-i1',
  solidId: 'cube',
  label: 'Ανάπτυγμα 2',
  patternCode: 'Σχήμα Π με επικάλυψη',
  isValid: false,
  diagnosticHint: 'Τρεις έδρες πέφτουν η μία πάνω στην άλλη στη βόρεια πλευρά και μένουν ανοιχτές έδρες.',
  geometry: {
    type: 'polyhedron',
    // Base (0,0), West (-1,0)->NW (-1,1), North (0,1), East (1,0)->NE (1,1)
    root: sq('base', CUBE_COLORS[0], true, [
      {
        parentEdgeIndex: 3,
        childEdgeIndex: 1,
        targetAngle: R90,
        face: sq('west', CUBE_COLORS[3], false, [
          { parentEdgeIndex: 2, childEdgeIndex: 0, targetAngle: R90, face: sq('nw', CUBE_COLORS[5]) },
        ]),
      },
      { parentEdgeIndex: 2, childEdgeIndex: 0, targetAngle: R90, face: sq('north', CUBE_COLORS[1]) },
      {
        parentEdgeIndex: 1,
        childEdgeIndex: 3,
        targetAngle: R90,
        face: sq('east', CUBE_COLORS[4], false, [
          { parentEdgeIndex: 2, childEdgeIndex: 0, targetAngle: R90, face: sq('ne', CUBE_COLORS[2]) },
        ]),
      },
    ]),
  },
};

const cubeInvalid2: NetDefinition = {
  id: 'cube-i2',
  solidId: 'cube',
  label: 'Ανάπτυγμα 4',
  patternCode: '5 στη σειρά',
  isValid: false,
  diagnosticHint: 'Τα 5 τετράγωνα στη σειρά τυλίγονται και επικαλύπτονται, ενώ η νότια πλευρά μένει ανοιχτή.',
  geometry: {
    type: 'polyhedron',
    // Base (0,0), West (-1,0), East (1,0) -> (2,0) -> (3,0), and North (0,1)
    root: sq('base', CUBE_COLORS[0], true, [
      { parentEdgeIndex: 3, childEdgeIndex: 1, targetAngle: R90, face: sq('west', CUBE_COLORS[3]) },
      { parentEdgeIndex: 2, childEdgeIndex: 0, targetAngle: R90, face: sq('north', CUBE_COLORS[1]) },
      {
        parentEdgeIndex: 1,
        childEdgeIndex: 3,
        targetAngle: R90,
        face: sq('east1', CUBE_COLORS[4], false, [
          {
            parentEdgeIndex: 1,
            childEdgeIndex: 3,
            targetAngle: R90,
            face: sq('east2', CUBE_COLORS[5], false, [
              { parentEdgeIndex: 1, childEdgeIndex: 3, targetAngle: R90, face: sq('east3', CUBE_COLORS[2]) },
            ]),
          },
        ]),
      },
    ]),
  },
};

// ============================================================
// 2. ΟΡΘΟΓΩΝΙΟ ΠΑΡΑΛΛΗΛΕΠΙΠΕΔΟ (Base 1.4 x 0.9, Height 0.6, 90°)
// ============================================================
const PW = 1.4;
const PD = 0.9;
const PH = 0.6;

function rectFace(
  id: string,
  w: number,
  d: number,
  color: string,
  isBase = false,
  children: PolyFaceNode['children'] = []
): PolyFaceNode {
  return { id, vertices: rectVerts(w, d), color, isBase, children };
}

const prismValid1: NetDefinition = {
  id: 'prism-v1',
  solidId: 'rectangular_prism',
  label: 'Ανάπτυγμα 1',
  patternCode: 'Σταυρός (καπάκι στο πλάι)',
  isValid: true,
  diagnosticHint: 'Το καπάκι ενώνεται με τη μικρή πλευρά και κλείνει τέλεια το κουτί.',
  geometry: {
    type: 'polyhedron',
    root: rectFace('base', PW, PD, PRISM_COLORS[0], true, [
      { parentEdgeIndex: 2, childEdgeIndex: 0, targetAngle: R90, face: rectFace('north', PW, PH, PRISM_COLORS[1]) },
      { parentEdgeIndex: 0, childEdgeIndex: 2, targetAngle: R90, face: rectFace('south', PW, PH, PRISM_COLORS[2]) },
      { parentEdgeIndex: 3, childEdgeIndex: 1, targetAngle: R90, face: rectFace('west', PH, PD, PRISM_COLORS[3]) },
      {
        parentEdgeIndex: 1,
        childEdgeIndex: 3,
        targetAngle: R90,
        face: rectFace('east', PH, PD, PRISM_COLORS[4], false, [
          { parentEdgeIndex: 1, childEdgeIndex: 3, targetAngle: R90, face: rectFace('top', PW, PD, PRISM_COLORS[5]) },
        ]),
      },
    ]),
  },
};

const prismValid2: NetDefinition = {
  id: 'prism-v2',
  solidId: 'rectangular_prism',
  label: 'Ανάπτυγμα 4',
  patternCode: 'Σταυρός (καπάκι μπροστά)',
  isValid: true,
  diagnosticHint: 'Το καπάκι ενώνεται με τη μεγάλη πλευρά και κλείνει σωστά το παραλληλεπίπεδο.',
  geometry: {
    type: 'polyhedron',
    root: rectFace('base', PW, PD, PRISM_COLORS[0], true, [
      {
        parentEdgeIndex: 2,
        childEdgeIndex: 0,
        targetAngle: R90,
        face: rectFace('north', PW, PH, PRISM_COLORS[1], false, [
          { parentEdgeIndex: 2, childEdgeIndex: 0, targetAngle: R90, face: rectFace('top', PW, PD, PRISM_COLORS[5]) },
        ]),
      },
      { parentEdgeIndex: 0, childEdgeIndex: 2, targetAngle: R90, face: rectFace('south', PW, PH, PRISM_COLORS[2]) },
      { parentEdgeIndex: 3, childEdgeIndex: 1, targetAngle: R90, face: rectFace('west', PH, PD, PRISM_COLORS[3]) },
      { parentEdgeIndex: 1, childEdgeIndex: 3, targetAngle: R90, face: rectFace('east', PH, PD, PRISM_COLORS[4]) },
    ]),
  },
};

const prismInvalid1: NetDefinition = {
  id: 'prism-i1',
  solidId: 'rectangular_prism',
  label: 'Ανάπτυγμα 2',
  patternCode: 'Διπλό πλάι με επικάλυψη',
  isValid: false,
  diagnosticHint: 'Η πλευρά που κρέμεται από το καπάκι πέφτει πάνω στη βόρεια έδρα και αφήνει τη νότια ανοιχτή.',
  geometry: {
    type: 'polyhedron',
    root: rectFace('base', PW, PD, PRISM_COLORS[0], true, [
      { parentEdgeIndex: 2, childEdgeIndex: 0, targetAngle: R90, face: rectFace('north', PW, PH, PRISM_COLORS[1]) },
      { parentEdgeIndex: 3, childEdgeIndex: 1, targetAngle: R90, face: rectFace('west', PH, PD, PRISM_COLORS[3]) },
      {
        parentEdgeIndex: 1,
        childEdgeIndex: 3,
        targetAngle: R90,
        face: rectFace('east', PH, PD, PRISM_COLORS[4], false, [
          {
            parentEdgeIndex: 1,
            childEdgeIndex: 3,
            targetAngle: R90,
            face: rectFace('top', PW, PD, PRISM_COLORS[5], false, [
              // Hinged to North edge of Top -> folds straight down onto North face!
              { parentEdgeIndex: 2, childEdgeIndex: 0, targetAngle: R90, face: rectFace('south_bad', PW, PH, PRISM_COLORS[2]) },
            ]),
          },
        ]),
      },
    ]),
  },
};

const prismInvalid2: NetDefinition = {
  id: 'prism-i2',
  solidId: 'rectangular_prism',
  label: 'Ανάπτυγμα 3',
  patternCode: 'Πλαϊνές στην ίδια πλευρά',
  isValid: false,
  diagnosticHint: 'Δύο πλαϊνές έδρες διπλώνουν στην ανατολική πλευρά και συγκρούονται, ενώ η δυτική μένει ανοιχτή.',
  geometry: {
    type: 'polyhedron',
    root: rectFace('base', PW, PD, PRISM_COLORS[0], true, [
      {
        parentEdgeIndex: 2,
        childEdgeIndex: 0,
        targetAngle: R90,
        face: rectFace('north', PW, PH, PRISM_COLORS[1], false, [
          // Attached to East edge (length PH = 0.6) of North flap -> folds onto East face!
          // Edge 1 of North (PW x PH) has length PH. Face (PD x PH) has Edge 3 of length PH!
          { parentEdgeIndex: 1, childEdgeIndex: 3, targetAngle: R90, face: rectFace('west_bad', PD, PH, PRISM_COLORS[3]) },
        ]),
      },
      { parentEdgeIndex: 0, childEdgeIndex: 2, targetAngle: R90, face: rectFace('south', PW, PH, PRISM_COLORS[2]) },
      {
        parentEdgeIndex: 1,
        childEdgeIndex: 3,
        targetAngle: R90,
        face: rectFace('east', PH, PD, PRISM_COLORS[4], false, [
          { parentEdgeIndex: 1, childEdgeIndex: 3, targetAngle: R90, face: rectFace('top', PW, PD, PRISM_COLORS[5]) },
        ]),
      },
    ]),
  },
};

// ============================================================
// 3. ΤΕΤΡΑΓΩΝΙΚΗ ΠΥΡΑΜΙΔΑ (Square base s = 1.2, triangle height h = 1.2)
// Exact base-to-side fold angle = 180° - acos((s/2)/h) = 120°
// Exact side-to-side fold angle = acos(0.25) ≈ 75.5224878°
// ============================================================
const PYR_S = 1.2;
const PYR_H = 1.2;
const PYR_BASE_ANGLE = Math.PI - Math.acos((PYR_S / 2) / PYR_H); // 120° exact
// Inward normals: n_N = (0, -0.5, +sqrt(3)/2), n_E = (-sqrt(3)/2, -0.5, 0) => n_N · n_E = 0.25
const PYR_SIDE_ANGLE = Math.acos(0.25);

function pyrTri(id: string, color: string, children: PolyFaceNode['children'] = []): PolyFaceNode {
  return {
    id,
    vertices: isoTriangleVerts(PYR_S, PYR_H),
    color,
    children,
  };
}

const sqPyrValid1: NetDefinition = {
  id: 'sqpyr-v1',
  solidId: 'square_pyramid',
  label: 'Ανάπτυγμα 1',
  patternCode: 'Αστέρι',
  isValid: true,
  diagnosticHint: 'Και τα 4 τρίγωνα διπλώνουν από τις 4 πλευρές της βάσης και συναντιούνται στην κορυφή.',
  geometry: {
    type: 'polyhedron',
    root: rectFace('base', PYR_S, PYR_S, SQ_PYR_COLORS[0], true, [
      { parentEdgeIndex: 2, childEdgeIndex: 0, targetAngle: PYR_BASE_ANGLE, face: pyrTri('north', SQ_PYR_COLORS[1]) },
      { parentEdgeIndex: 0, childEdgeIndex: 0, targetAngle: PYR_BASE_ANGLE, face: pyrTri('south', SQ_PYR_COLORS[2]) },
      { parentEdgeIndex: 3, childEdgeIndex: 0, targetAngle: PYR_BASE_ANGLE, face: pyrTri('west', SQ_PYR_COLORS[3]) },
      { parentEdgeIndex: 1, childEdgeIndex: 0, targetAngle: PYR_BASE_ANGLE, face: pyrTri('east', SQ_PYR_COLORS[4]) },
    ]),
  },
};

const sqPyrValid2: NetDefinition = {
  id: 'sqpyr-v2',
  solidId: 'square_pyramid',
  label: 'Ανάπτυγμα 3',
  patternCode: 'Πλαϊνό τρίγωνο σε σειρά',
  isValid: true,
  diagnosticHint: 'Το 4ο τρίγωνο τυλίγεται από την πλάγια ακμή του βόρειου τριγώνου και κλείνει την ανατολική πλευρά!',
  geometry: {
    type: 'polyhedron',
    // North triangle's edge 0 is attached to Base's North edge (edge 2: NE -> NW).
    // Because child edge 0 (SW -> SE) maps opposite to parent edge (NE -> NW),
    // North's SW maps to NW and North's SE maps to NE? Wait:
    // Parent edge 2 goes NE -> NW. Child edge 0 goes SW -> SE.
    // Attachment matches child edge opposite to parent edge:
    //   child SW -> parent NW? Let's check:
    //   Parent edge: A = NE (+0.6,-0.6), B = NW (-0.6,-0.6).
    //   Child edge: C0 = SW (-0.6,0), C1 = SE (+0.6,0).
    //   Matching opposite direction: C0 maps to B (NW), C1 maps to A (NE)!
    //   Therefore:
    //   - North's edge 1 (SE -> Apex) starts at NE! So attaching East triangle's edge 2 (Apex -> SW)
    //     matches C_apex -> Apex and C_sw -> NE, placing East triangle's base along NE -> SE!
    root: rectFace('base', PYR_S, PYR_S, SQ_PYR_COLORS[0], true, [
      {
        parentEdgeIndex: 2,
        childEdgeIndex: 0,
        targetAngle: PYR_BASE_ANGLE,
        face: pyrTri('north', SQ_PYR_COLORS[1], [
          { parentEdgeIndex: 1, childEdgeIndex: 2, targetAngle: PYR_SIDE_ANGLE, face: pyrTri('east_chain', SQ_PYR_COLORS[4]) },
        ]),
      },
      { parentEdgeIndex: 0, childEdgeIndex: 0, targetAngle: PYR_BASE_ANGLE, face: pyrTri('south', SQ_PYR_COLORS[2]) },
      { parentEdgeIndex: 3, childEdgeIndex: 0, targetAngle: PYR_BASE_ANGLE, face: pyrTri('west', SQ_PYR_COLORS[3]) },
    ]),
  },
};

const sqPyrInvalid1: NetDefinition = {
  id: 'sqpyr-i1',
  solidId: 'square_pyramid',
  label: 'Ανάπτυγμα 2',
  patternCode: 'Επικάλυψη στη δυτική πλευρά',
  isValid: false,
  diagnosticHint: 'Το τρίγωνο στη δυτική αλυσίδα πέφτει πάνω στο βόρειο τρίγωνο και η ανατολική πλευρά μένει ανοιχτή.',
  geometry: {
    type: 'polyhedron',
    // Base has North, South, West. A 4th triangle is chained to West's North side edge (edge 1 of West -> overlaps North!),
    // leaving East completely open!
    root: rectFace('base', PYR_S, PYR_S, SQ_PYR_COLORS[0], true, [
      { parentEdgeIndex: 2, childEdgeIndex: 0, targetAngle: PYR_BASE_ANGLE, face: pyrTri('north', SQ_PYR_COLORS[1]) },
      { parentEdgeIndex: 0, childEdgeIndex: 0, targetAngle: PYR_BASE_ANGLE, face: pyrTri('south', SQ_PYR_COLORS[2]) },
      {
        parentEdgeIndex: 3,
        childEdgeIndex: 0,
        targetAngle: PYR_BASE_ANGLE,
        face: pyrTri('west', SQ_PYR_COLORS[3], [
          // West attaches to edge 3 (NW -> SW): C0(SW) -> SW, C1(SE) -> NW.
          // So West's edge 1 (SE -> Apex) runs NW -> Apex! Attaching child edge 2 folds onto North!
          { parentEdgeIndex: 1, childEdgeIndex: 2, targetAngle: PYR_SIDE_ANGLE, face: pyrTri('overlap_north', SQ_PYR_COLORS[4]) },
        ]),
      },
    ]),
  },
};

const sqPyrInvalid2: NetDefinition = {
  id: 'sqpyr-i2',
  solidId: 'square_pyramid',
  label: 'Ανάπτυγμα 4',
  patternCode: 'Δύο ανοιχτές πλευρές',
  isValid: false,
  diagnosticHint: 'Τα τρίγωνα είναι μόνο σε δύο πλευρές, συγκρούονται μεταξύ τους και αφήνουν δύο πλευρές ανοιχτές.',
  geometry: {
    type: 'polyhedron',
    root: rectFace('base', PYR_S, PYR_S, SQ_PYR_COLORS[0], true, [
      {
        parentEdgeIndex: 2,
        childEdgeIndex: 0,
        targetAngle: PYR_BASE_ANGLE,
        face: pyrTri('north', SQ_PYR_COLORS[1], [
          // North edge 2 (Apex -> NW) folds onto West!
          { parentEdgeIndex: 2, childEdgeIndex: 1, targetAngle: PYR_SIDE_ANGLE, face: pyrTri('overlap_west', SQ_PYR_COLORS[4]) },
        ]),
      },
      {
        parentEdgeIndex: 3,
        childEdgeIndex: 0,
        targetAngle: PYR_BASE_ANGLE,
        face: pyrTri('west', SQ_PYR_COLORS[3], [
          // West edge 1 (NW -> Apex) folds onto North!
          { parentEdgeIndex: 1, childEdgeIndex: 2, targetAngle: PYR_SIDE_ANGLE, face: pyrTri('overlap_north', SQ_PYR_COLORS[2]) },
        ]),
      },
    ]),
  },
};

// ============================================================
// 4. ΤΡΙΓΩΝΙΚΗ ΠΥΡΑΜΙΔΑ (Regular Tetrahedron: s = 1.3, angle = 180° - acos(1/3))
// ============================================================
const TET_S = 1.3;
const TET_ANGLE = Math.PI - Math.acos(1 / 3); // ~109.47122°

function eqTri(id: string, color: string, isBase = false, children: PolyFaceNode['children'] = []): PolyFaceNode {
  return {
    id,
    vertices: eqTriangleVerts(TET_S),
    color,
    isBase,
    children,
  };
}

const tetraValid1: NetDefinition = {
  id: 'tetra-v1',
  solidId: 'triangular_pyramid',
  label: 'Ανάπτυγμα 1',
  patternCode: 'Μεγάλο τρίγωνο',
  isValid: true,
  diagnosticHint: 'Και τα 3 εξωτερικά τρίγωνα κλείνουν ομοιόμορφα πάνω από τη βάση.',
  geometry: {
    type: 'polyhedron',
    root: eqTri('base', TETRA_COLORS[0], true, [
      { parentEdgeIndex: 0, childEdgeIndex: 0, targetAngle: TET_ANGLE, face: eqTri('t1', TETRA_COLORS[1]) },
      { parentEdgeIndex: 1, childEdgeIndex: 0, targetAngle: TET_ANGLE, face: eqTri('t2', TETRA_COLORS[2]) },
      { parentEdgeIndex: 2, childEdgeIndex: 0, targetAngle: TET_ANGLE, face: eqTri('t3', TETRA_COLORS[3]) },
    ]),
  },
};

const tetraValid2: NetDefinition = {
  id: 'tetra-v2',
  solidId: 'triangular_pyramid',
  label: 'Ανάπτυγμα 4',
  patternCode: 'Παραλληλόγραμμο',
  isValid: true,
  diagnosticHint: 'Το 4ο τρίγωνο διπλώνει από την πλευρά του διπλανού του και κλείνει τέλεια το τετράεδρο.',
  geometry: {
    type: 'polyhedron',
    // Base has t1 on edge 0 (South: SW->SE), t2 on edge 1 (Right: SE->Apex).
    // Empty edge on Base is edge 2 (Left: Apex->SW).
    // t1 attaches edge 0 (SW->SE) opposite to Base edge 0 (SW->SE), so t1.V0 -> Base.SE and t1.V1 -> Base.SW.
    // Therefore t1's edge 1 (V1 -> V2) touches Base.SW (adjacent to empty Base edge 2)!
    // So attaching t3 to t1's edge 1 swings t3 cleanly into Base edge 2!
    root: eqTri('base', TETRA_COLORS[0], true, [
      {
        parentEdgeIndex: 0,
        childEdgeIndex: 0,
        targetAngle: TET_ANGLE,
        face: eqTri('t1', TETRA_COLORS[1], false, [
          { parentEdgeIndex: 1, childEdgeIndex: 0, targetAngle: TET_ANGLE, face: eqTri('t3', TETRA_COLORS[3]) },
        ]),
      },
      { parentEdgeIndex: 1, childEdgeIndex: 0, targetAngle: TET_ANGLE, face: eqTri('t2', TETRA_COLORS[2]) },
    ]),
  },
};

const tetraInvalid1: NetDefinition = {
  id: 'tetra-i1',
  solidId: 'triangular_pyramid',
  label: 'Ανάπτυγμα 2',
  patternCode: 'Βεντάλια γύρω από 1 κορυφή',
  isValid: false,
  diagnosticHint: 'Τέσσερα τρίγωνα γύρω από την ίδια κορυφή δεν χωράνε — το 4ο πέφτει πάνω στη βάση!',
  geometry: {
    type: 'polyhedron',
    // Fan around vertex Base.SW (V0):
    // t1 on Base edge 0 (V0->V1): t1.V1 maps to Base.V0.
    // t2 on t1 edge 1 (t1.V1->t1.V2): t2.V1 maps to t1.V1 (= Base.V0).
    // t3 on t2 edge 1 (t2.V1->t2.V2): t3.V1 maps to Base.V0 -> folds directly onto Base!
    root: eqTri('base', TETRA_COLORS[0], true, [
      {
        parentEdgeIndex: 0,
        childEdgeIndex: 0,
        targetAngle: TET_ANGLE,
        face: eqTri('t1', TETRA_COLORS[1], false, [
          {
            parentEdgeIndex: 1,
            childEdgeIndex: 0,
            targetAngle: TET_ANGLE,
            face: eqTri('t2', TETRA_COLORS[2], false, [
              { parentEdgeIndex: 1, childEdgeIndex: 0, targetAngle: TET_ANGLE, face: eqTri('t3', TETRA_COLORS[3]) },
            ]),
          },
        ]),
      },
    ]),
  },
};

const tetraInvalid2: NetDefinition = {
  id: 'tetra-i2',
  solidId: 'triangular_pyramid',
  label: 'Ανάπτυγμα 3',
  patternCode: 'Δύο τρίγωνα στην ίδια έδρα',
  isValid: false,
  diagnosticHint: 'Δύο τρίγωνα διπλώνουν ακριβώς στην ίδια θέση, αφήνοντας μία πλευρά ανοιχτή.',
  geometry: {
    type: 'polyhedron',
    // Base has t1 on edge 0 and t2 on edge 1.
    // Attaching t3 to t1's edge 2 (which touches Base.SE -> adjacent to t2!) folds t3 directly onto t2!
    root: eqTri('base', TETRA_COLORS[0], true, [
      {
        parentEdgeIndex: 0,
        childEdgeIndex: 0,
        targetAngle: TET_ANGLE,
        face: eqTri('t1', TETRA_COLORS[1], false, [
          { parentEdgeIndex: 2, childEdgeIndex: 0, targetAngle: TET_ANGLE, face: eqTri('t3', TETRA_COLORS[3]) },
        ]),
      },
      { parentEdgeIndex: 1, childEdgeIndex: 0, targetAngle: TET_ANGLE, face: eqTri('t2', TETRA_COLORS[2]) },
    ]),
  },
};

export const POLYHEDRA_SOLIDS: SolidDefinition[] = [
  {
    id: 'cube',
    name: 'Κύβος',
    shortSubtitle: '6 ίσα τετράγωνα',
    accentColor: '#0284c7',
    cardBg: '#f0f9ff',
    // Mixed order: Valid, Invalid, Valid, Invalid so students genuinely predict
    nets: [cubeValid1, cubeInvalid1, cubeValid2, cubeInvalid2],
  },
  {
    id: 'rectangular_prism',
    name: 'Ορθογώνιο Παραλληλεπίπεδο',
    shortSubtitle: '6 ορθογώνιες έδρες',
    accentColor: '#059669',
    cardBg: '#ecfdf5',
    nets: [prismValid1, prismInvalid1, prismInvalid2, prismValid2],
  },
  {
    id: 'square_pyramid',
    name: 'Τετραγωνική Πυραμίδα',
    shortSubtitle: '1 τετράγωνο + 4 τρίγωνα',
    accentColor: '#d97706',
    cardBg: '#fffbeb',
    nets: [sqPyrValid1, sqPyrInvalid1, sqPyrValid2, sqPyrInvalid2],
  },
  {
    id: 'triangular_pyramid',
    name: 'Τριγωνική Πυραμίδα',
    shortSubtitle: '4 ισόπλευρα τρίγωνα',
    accentColor: '#7c3aed',
    cardBg: '#f5f3ff',
    nets: [tetraValid1, tetraInvalid1, tetraInvalid2, tetraValid2],
  },
];
