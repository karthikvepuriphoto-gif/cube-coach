// Cube Coach — Core 2x2 and 3x3 Cube Model, Moves, Validation, and Utilities
// Orientation convention:
//   U = White (Top), D = Yellow (Bottom), F = Green (Front),
//   B = Blue (Back), R = Red (Right), L = Orange (Left)
// (Standard Western cube held with White on Top and Green facing you!)

export const COLORS = {
  Y: { code: 'Y', name: 'Yellow', hex: '#FACC15', text: '#18223A' },
  W: { code: 'W', name: 'White',  hex: '#FFFFFF', text: '#18223A' },
  G: { code: 'G', name: 'Green',  hex: '#16A34A', text: '#FFFFFF' },
  B: { code: 'B', name: 'Blue',   hex: '#2563EB', text: '#FFFFFF' },
  O: { code: 'O', name: 'Orange', hex: '#F97316', text: '#FFFFFF' },
  R: { code: 'R', name: 'Red',    hex: '#DC2626', text: '#FFFFFF' },
};

export const COLOR_ORDER = ['W', 'Y', 'G', 'B', 'R', 'O'];

// Face order matches Kociemba / cubejs: U, R, F, D, L, B
export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'];

export const SOLVED_FACE_COLOR = {
  U: 'W',
  R: 'R',
  F: 'G',
  D: 'Y',
  L: 'O',
  B: 'B',
};

export const OPPOSITE_COLOR = {
  W: 'Y', Y: 'W',
  G: 'B', B: 'G',
  R: 'O', O: 'R',
};

export const FACE_NAMES = {
  U: 'Top (White)',
  D: 'Bottom (Yellow)',
  F: 'Front (Green)',
  B: 'Back (Blue)',
  R: 'Right (Red)',
  L: 'Left (Orange)',
};

// Plain-English descriptions for every move
export function describeMove(move) {
  if (move === 'Flip') return 'Flip it! White goes to the bottom. Keep the same front color facing you.';
  const face = move[0];
  const mod = move.slice(1);
  const faceWord = {
    U: 'Top',
    D: 'Bottom',
    R: 'Right',
    L: 'Left',
    F: 'Front',
    B: 'Back',
  }[face] || face;

  const dirHint = {
    U: mod === "'" ? 'to the right (counter-clockwise)' : mod === '2' ? 'halfway around (180°)' : 'to the left (clockwise)',
    D: mod === "'" ? 'to the left (counter-clockwise)' : mod === '2' ? 'halfway around (180°)' : 'to the right (clockwise)',
    R: mod === "'" ? 'down toward you (counter-clockwise)' : mod === '2' ? 'halfway around (180°)' : 'up away from you (clockwise)',
    L: mod === "'" ? 'up away from you (counter-clockwise)' : mod === '2' ? 'halfway around (180°)' : 'down toward you (clockwise)',
    F: mod === "'" ? 'counter-clockwise (left)' : mod === '2' ? 'halfway around (180°)' : 'clockwise (right)',
    B: mod === "'" ? 'counter-clockwise' : mod === '2' ? 'halfway around (180°)' : 'clockwise',
  }[face] || '';

  if (mod === '2') return `Turn the ${faceWord} face ${dirHint}`;
  return `Turn the ${faceWord} face ${dirHint}`;
}

export function invertMove(move) {
  if (!move || move === 'Flip') return move;
  const f = move[0];
  const m = move.slice(1);
  if (m === '2') return f + '2';
  if (m === "'") return f;
  return f + "'";
}

export function invertMoves(moves) {
  return [...moves].reverse().map(invertMove);
}

export function parseMoves(str) {
  if (Array.isArray(str)) return str.filter(Boolean);
  if (!str || typeof str !== 'string') return [];
  return str.trim().split(/\s+/).filter(Boolean);
}

// Simplify consecutive same-face moves (e.g. U U -> U2, R R' -> nothing)
export function simplifyMoves(moves) {
  const out = [];
  for (const mv of moves) {
    if (!mv) continue;
    const f = mv[0];
    const q = mv.endsWith('2') ? 2 : mv.endsWith("'") ? 3 : 1;
    if (out.length > 0 && out[out.length - 1][0] === f) {
      const prev = out.pop();
      const pq = prev.endsWith('2') ? 2 : prev.endsWith("'") ? 3 : 1;
      const sum = (pq + q) % 4;
      if (sum === 1) out.push(f);
      else if (sum === 2) out.push(f + '2');
      else if (sum === 3) out.push(f + "'");
    } else {
      out.push(mv);
    }
  }
  return out;
}

// ============================================================
// 3x3 CUBE MODEL (54 stickers: U 0..8, R 9..17, F 18..26, D 27..35, L 36..44, B 45..53)
// ============================================================
export function createSolved3x3() {
  const s = new Array(54);
  FACES.forEach((f, fi) => {
    const c = SOLVED_FACE_COLOR[f];
    for (let i = 0; i < 9; i++) s[fi * 9 + i] = c;
  });
  return s;
}

function cycle4(arr, a, b, c, d) {
  const t = arr[d];
  arr[d] = arr[c];
  arr[c] = arr[b];
  arr[b] = arr[a];
  arr[a] = t;
}

function rotateFaceCW3(s, base) {
  cycle4(s, base + 0, base + 2, base + 8, base + 6);
  cycle4(s, base + 1, base + 5, base + 7, base + 3);
}

function applyQuarter3x3(s, face) {
  switch (face) {
    case 'U':
      rotateFaceCW3(s, 0);
      cycle4(s, 18, 36, 45, 9);
      cycle4(s, 19, 37, 46, 10);
      cycle4(s, 20, 38, 47, 11);
      break;
    case 'D':
      rotateFaceCW3(s, 27);
      cycle4(s, 24, 15, 51, 42);
      cycle4(s, 25, 16, 52, 43);
      cycle4(s, 26, 17, 53, 44);
      break;
    case 'F':
      rotateFaceCW3(s, 18);
      cycle4(s, 6, 9, 29, 44);
      cycle4(s, 7, 12, 28, 41);
      cycle4(s, 8, 15, 27, 38);
      break;
    case 'B':
      rotateFaceCW3(s, 45);
      cycle4(s, 2, 36, 33, 17);
      cycle4(s, 1, 39, 34, 14);
      cycle4(s, 0, 42, 35, 11);
      break;
    case 'R':
      rotateFaceCW3(s, 9);
      cycle4(s, 2, 51, 29, 20);
      cycle4(s, 5, 48, 32, 23);
      cycle4(s, 8, 45, 35, 26);
      break;
    case 'L':
      rotateFaceCW3(s, 36);
      cycle4(s, 0, 18, 27, 53);
      cycle4(s, 3, 21, 30, 50);
      cycle4(s, 6, 24, 33, 47);
      break;
  }
}

export function applyMove3x3(state, move) {
  const s = state.slice();
  const face = move[0];
  const mod = move.slice(1);
  const times = mod === '2' ? 2 : mod === "'" ? 3 : 1;
  for (let i = 0; i < times; i++) applyQuarter3x3(s, face);
  return s;
}

export function applyMoves3x3(state, moves) {
  let s = state.slice();
  for (const mv of parseMoves(moves)) {
    const face = mv[0];
    const mod = mv.slice(1);
    const times = mod === '2' ? 2 : mod === "'" ? 3 : 1;
    for (let i = 0; i < times; i++) applyQuarter3x3(s, face);
  }
  return s;
}

export function isSolved3x3(s) {
  for (let f = 0; f < 6; f++) {
    const c = s[f * 9 + 4];
    for (let i = 0; i < 9; i++) {
      if (s[f * 9 + i] !== c) return false;
    }
  }
  return true;
}

// ============================================================
// 2x2 CUBE MODEL (24 stickers: U 0..3, R 4..7, F 8..11, D 12..15, L 16..19, B 20..23)
// Each face:
//   0 1
//   2 3
// ============================================================
export function createSolved2x2() {
  const s = new Array(24);
  FACES.forEach((f, fi) => {
    const c = SOLVED_FACE_COLOR[f];
    for (let i = 0; i < 4; i++) s[fi * 4 + i] = c;
  });
  return s;
}

function rotateFaceCW2(s, base) {
  cycle4(s, base + 0, base + 1, base + 3, base + 2);
}

function applyQuarter2x2(s, face) {
  switch (face) {
    case 'U':
      rotateFaceCW2(s, 0);
      cycle4(s, 8, 16, 20, 4);
      cycle4(s, 9, 17, 21, 5);
      break;
    case 'D':
      rotateFaceCW2(s, 12);
      cycle4(s, 10, 6, 22, 18);
      cycle4(s, 11, 7, 23, 19);
      break;
    case 'F':
      rotateFaceCW2(s, 8);
      cycle4(s, 2, 4, 13, 19);
      cycle4(s, 3, 6, 12, 17);
      break;
    case 'B':
      rotateFaceCW2(s, 20);
      cycle4(s, 1, 16, 14, 7);
      cycle4(s, 0, 18, 15, 5);
      break;
    case 'R':
      rotateFaceCW2(s, 4);
      cycle4(s, 1, 22, 13, 9);
      cycle4(s, 3, 20, 15, 11);
      break;
    case 'L':
      rotateFaceCW2(s, 16);
      cycle4(s, 0, 8, 12, 23);
      cycle4(s, 2, 10, 14, 21);
      break;
  }
}

export function applyMove2x2(state, move) {
  const s = state.slice();
  const face = move[0];
  const mod = move.slice(1);
  const times = mod === '2' ? 2 : mod === "'" ? 3 : 1;
  for (let i = 0; i < times; i++) applyQuarter2x2(s, face);
  return s;
}

export function applyMoves2x2(state, moves) {
  let s = state.slice();
  for (const mv of parseMoves(moves)) {
    const face = mv[0];
    const mod = mv.slice(1);
    const times = mod === '2' ? 2 : mod === "'" ? 3 : 1;
    for (let i = 0; i < times; i++) applyQuarter2x2(s, face);
  }
  return s;
}

export function isSolved2x2(s) {
  for (let f = 0; f < 6; f++) {
    const c = s[f * 4];
    for (let i = 1; i < 4; i++) {
      if (s[f * 4 + i] !== c) return false;
    }
  }
  return true;
}

export function createSolved(size) {
  return size === 2 ? createSolved2x2() : createSolved3x3();
}

export function applyMove(size, state, move) {
  return size === 2 ? applyMove2x2(state, move) : applyMove3x3(state, move);
}

export function applyMoves(size, state, moves) {
  return size === 2 ? applyMoves2x2(state, moves) : applyMoves3x3(state, moves);
}

export function isSolved(size, state) {
  return size === 2 ? isSolved2x2(state) : isSolved3x3(state);
}

// ============================================================
// SCRAMBLE GENERATOR
// ============================================================
const AXIS = { U: 0, D: 0, R: 1, L: 1, F: 2, B: 2 };

export function generateScramble(size, length = size === 2 ? 11 : 20) {
  const allowedFaces = size === 2 ? ['U', 'R', 'F'] : ['U', 'D', 'R', 'L', 'F', 'B'];
  const mods = ['', "'", '2'];
  const moves = [];
  let lastFace = '';
  let lastAxis = -1;
  while (moves.length < length) {
    const f = allowedFaces[Math.floor(Math.random() * allowedFaces.length)];
    if (f === lastFace) continue;
    if (size === 3 && AXIS[f] === lastAxis && moves.length >= 2 && AXIS[moves[moves.length - 2][0]] === AXIS[f]) {
      continue;
    }
    const m = mods[Math.floor(Math.random() * mods.length)];
    moves.push(f + m);
    lastFace = f;
    lastAxis = AXIS[f];
  }
  return moves;
}

// ============================================================
// VALIDATION — 3x3 & 2x2
// ============================================================
// Corner facelet triples in clockwise order around the corner (first sticker is U or D)
export const CORNERS_3x3 = [
  [8, 9, 20],   // URF
  [6, 18, 38],  // UFL
  [0, 36, 47],  // ULB
  [2, 45, 11],  // UBR
  [29, 26, 15], // DFR
  [27, 44, 24], // DLF
  [33, 53, 42], // DBL
  [35, 17, 51], // DRB
];

export const EDGES_3x3 = [
  [5, 10],  // UR
  [7, 19],  // UF
  [3, 37],  // UL
  [1, 46],  // UB
  [32, 16], // DR
  [28, 25], // DF
  [30, 43], // DL
  [34, 52], // DB
  [23, 12], // FR
  [21, 41], // FL
  [50, 39], // BL
  [48, 14], // BR
];

export const CORNERS_2x2 = [
  [3, 4, 9],    // URF
  [2, 8, 17],   // UFL
  [0, 16, 21],  // ULB
  [1, 20, 5],   // UBR
  [13, 11, 6],  // DFR
  [12, 19, 10], // DLF
  [14, 23, 18], // DBL
  [15, 7, 22],  // DRB
];

function permutationParity(perm) {
  let inv = 0;
  for (let i = 0; i < perm.length; i++) {
    for (let j = i + 1; j < perm.length; j++) {
      if (perm[i] > perm[j]) inv++;
    }
  }
  return inv % 2;
}

export function validate3x3(state) {
  if (!Array.isArray(state) || state.length !== 54) {
    return { valid: false, reason: 'Cube state is incomplete.' };
  }
  const emptyCount = state.filter(c => !c || !COLORS[c]).length;
  if (emptyCount > 0) {
    return {
      valid: false,
      reason: `Please paint all stickers first — ${emptyCount} sticker${emptyCount === 1 ? ' is' : 's are'} still blank.`,
    };
  }

  // Check centers
  const centers = FACES.map((_, fi) => state[fi * 9 + 4]);
  const centerSet = new Set(centers);
  if (centerSet.size !== 6) {
    return { valid: false, reason: 'All 6 center stickers must be different colors!' };
  }
  // Map color -> face letter based on centers
  const colorToFace = {};
  FACES.forEach((f, fi) => { colorToFace[centers[fi]] = f; });

  // Check color counts
  const counts = { W: 0, Y: 0, G: 0, B: 0, R: 0, O: 0 };
  for (const c of state) counts[c]++;
  const badCounts = COLOR_ORDER.filter(c => counts[c] !== 9);
  if (badCounts.length > 0) {
    const details = badCounts.map(c => `${COLORS[c].name}: ${counts[c]}/9`).join(', ');
    return {
      valid: false,
      reason: `Each color needs exactly 9 stickers. Check: ${details}.`,
    };
  }

  // Convert to face-letter state so validation works for any center orientation
  const fState = state.map(c => colorToFace[c]);

  // Expected solved corner face triples (clockwise from U/D)
  const solvedCorners = [
    ['U', 'R', 'F'],
    ['U', 'F', 'L'],
    ['U', 'L', 'B'],
    ['U', 'B', 'R'],
    ['D', 'F', 'R'],
    ['D', 'L', 'F'],
    ['D', 'B', 'L'],
    ['D', 'R', 'B'],
  ];

  const solvedEdges = [
    ['U', 'R'], ['U', 'F'], ['U', 'L'], ['U', 'B'],
    ['D', 'R'], ['D', 'F'], ['D', 'L'], ['D', 'B'],
    ['F', 'R'], ['F', 'L'], ['B', 'L'], ['B', 'R'],
  ];

  const cornerPerm = [];
  let cornerOrientSum = 0;
  const seenCorners = new Set();

  for (let i = 0; i < 8; i++) {
    const [a, b, c] = CORNERS_3x3[i].map(idx => fState[idx]);
    let found = -1;
    let ori = 0;
    for (let j = 0; j < 8; j++) {
      const sc = solvedCorners[j];
      if (a === sc[0] && b === sc[1] && c === sc[2]) { found = j; ori = 0; break; }
      if (b === sc[0] && c === sc[1] && a === sc[2]) { found = j; ori = 1; break; }
      if (c === sc[0] && a === sc[1] && b === sc[2]) { found = j; ori = 2; break; }
    }
    if (found === -1) {
      return {
        valid: false,
        reason: 'One of the corner pieces has an impossible color mix! Double-check your corner stickers.',
      };
    }
    if (seenCorners.has(found)) {
      return {
        valid: false,
        reason: 'Two corner pieces look identical! Double-check your corner stickers.',
      };
    }
    seenCorners.add(found);
    cornerPerm.push(found);
    cornerOrientSum += ori;
  }

  const edgePerm = [];
  let edgeOrientSum = 0;
  const seenEdges = new Set();

  for (let i = 0; i < 12; i++) {
    const [a, b] = EDGES_3x3[i].map(idx => fState[idx]);
    let found = -1;
    let ori = 0;
    for (let j = 0; j < 12; j++) {
      const se = solvedEdges[j];
      if (a === se[0] && b === se[1]) { found = j; ori = 0; break; }
      if (a === se[1] && b === se[0]) { found = j; ori = 1; break; }
    }
    if (found === -1) {
      return {
        valid: false,
        reason: 'One of the edge pieces has an impossible color pair! Double-check your edge stickers.',
      };
    }
    if (seenEdges.has(found)) {
      return {
        valid: false,
        reason: 'Two edge pieces look identical! Double-check your edge stickers.',
      };
    }
    seenEdges.add(found);
    edgePerm.push(found);
    edgeOrientSum += ori;
  }

  if (cornerOrientSum % 3 !== 0) {
    return {
      valid: false,
      reason: 'Impossible cube: a corner is twisted! Check your corner stickers (or see if a corner on your real cube got twisted by accident).',
    };
  }
  if (edgeOrientSum % 2 !== 0) {
    return {
      valid: false,
      reason: 'Impossible cube: an edge is flipped! Double-check your edge stickers.',
    };
  }
  if (permutationParity(cornerPerm) !== permutationParity(edgePerm)) {
    return {
      valid: false,
      reason: 'Impossible cube: two pieces are swapped! Double-check your stickers — on a real cube, two pieces cannot swap by themselves.',
    };
  }

  return { valid: true, facelets: fState.join('') };
}

// Reference solved 2x2 corners in our standard Western color scheme (W=U, R=R, G=F, Y=D, O=L, B=B)
const STANDARD_2x2_CORNERS = CORNERS_2x2.map(([a, b, c]) => {
  const s = createSolved2x2();
  return [s[a], s[b], s[c]];
});

export function validate2x2(state) {
  if (!Array.isArray(state) || state.length !== 24) {
    return { valid: false, reason: 'Cube state is incomplete.' };
  }
  const emptyCount = state.filter(c => !c || !COLORS[c]).length;
  if (emptyCount > 0) {
    return {
      valid: false,
      reason: `Please paint all stickers first — ${emptyCount} sticker${emptyCount === 1 ? ' is' : 's are'} still blank.`,
    };
  }
  const counts = { W: 0, Y: 0, G: 0, B: 0, R: 0, O: 0 };
  for (const c of state) counts[c]++;
  const badCounts = COLOR_ORDER.filter(c => counts[c] !== 4);
  if (badCounts.length > 0) {
    const details = badCounts.map(c => `${COLORS[c].name}: ${counts[c]}/4`).join(', ');
    return {
      valid: false,
      reason: `Each color needs exactly 4 stickers. Check: ${details}.`,
    };
  }

  let orientSum = 0;
  const seen = new Set();
  for (let i = 0; i < 8; i++) {
    const [a, b, c] = CORNERS_2x2[i].map(idx => state[idx]);
    let found = -1;
    let ori = 0;
    for (let j = 0; j < 8; j++) {
      const sc = STANDARD_2x2_CORNERS[j];
      if (a === sc[0] && b === sc[1] && c === sc[2]) { found = j; ori = 0; break; }
      if (b === sc[0] && c === sc[1] && a === sc[2]) { found = j; ori = 1; break; }
      if (c === sc[0] && a === sc[1] && b === sc[2]) { found = j; ori = 2; break; }
    }
    if (found === -1) {
      return {
        valid: false,
        reason: 'One of the corners has an impossible color mix (or wrong color order)! Double-check your stickers.',
      };
    }
    if (seen.has(found)) {
      return {
        valid: false,
        reason: 'Two corners look identical! Double-check your stickers.',
      };
    }
    seen.add(found);
    orientSum += ori;
  }

  if (orientSum % 3 !== 0) {
    return {
      valid: false,
      reason: 'Impossible 2×2 cube: a corner is twisted! Double-check your stickers (or check if a corner on your real cube got twisted).',
    };
  }

  return { valid: true };
}

export function validateCube(size, state) {
  return size === 2 ? validate2x2(state) : validate3x3(state);
}

// Default tap-to-enter behavior. Prefer the face's own color for a blank sticker.
export function nextStickerColor(size, state, idx) {
  const target = size * size;
  const counts = Object.fromEntries(COLOR_ORDER.map(c => [c, 0]));
  for (const c of state) if (c in counts) counts[c]++;
  const current = state[idx];
  const home = SOLVED_FACE_COLOR[FACES[Math.floor(idx / target)]];

  if (!current) {
    if (counts[home] < target) return home;
    let best = COLOR_ORDER[0];
    for (const c of COLOR_ORDER) if (counts[c] < counts[best]) best = c;
    return best;
  }

  const start = COLOR_ORDER.indexOf(current);
  const cycle = COLOR_ORDER.map((_, i) => COLOR_ORDER[(start + i + 1) % COLOR_ORDER.length])
    .filter(c => c !== current);
  // If a color is overused, allow every color so the child can correct mistakes.
  const overused = COLOR_ORDER.some(c => counts[c] > target);
  if (overused) return cycle[0];
  const available = cycle.filter(c => counts[c] < target);
  // A fully solved starting cube has every color complete; still allow changes.
  return available[0] || cycle[0];
}
