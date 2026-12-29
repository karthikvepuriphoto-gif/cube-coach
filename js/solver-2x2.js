// Cube Coach — 2x2 Optimal Solver (<=11 moves, Bidirectional BFS) + 2x2 Beginner Solver
import { flipCube, withWhiteFirstFlip } from './orientation.js';
import {
  FACES, OPPOSITE_COLOR, CORNERS_2x2,
  applyMove2x2, applyMoves2x2, isSolved2x2, invertMove, simplifyMoves, validate2x2,
} from './cube-model.js';

const MOVES_URF = ['U', "U'", 'U2', 'R', "R'", 'R2', 'F', "F'", 'F2'];

// Build the unique solved 2x2 state whose DBL corner matches the input state's DBL corner!
// DBL corner indices: [14 (D), 23 (B), 18 (L)]
function targetSolvedForDBL(state) {
  const cD = state[14];
  const cB = state[23];
  const cL = state[18];
  const cU = OPPOSITE_COLOR[cD];
  const cF = OPPOSITE_COLOR[cB];
  const cR = OPPOSITE_COLOR[cL];
  const faceColor = { U: cU, R: cR, F: cF, D: cD, L: cL, B: cB };
  const s = new Array(24);
  FACES.forEach((f, fi) => {
    for (let i = 0; i < 4; i++) s[fi * 4 + i] = faceColor[f];
  });
  return s;
}

// Canonicalize a 2x2 state relative to its DBL corner so the precomputed depth-5 table works for ANY orientation!
// Maps DBL's (D, B, L) colors and their opposites to fixed digits '0'..'5'
function encodeRelative(state) {
  const cD = state[14];
  const cB = state[23];
  const cL = state[18];
  const map = {
    [OPPOSITE_COLOR[cD]]: '0', // U
    [OPPOSITE_COLOR[cL]]: '1', // R
    [OPPOSITE_COLOR[cB]]: '2', // F
    [cD]: '3',                 // D
    [cL]: '4',                 // L
    [cB]: '5',                 // B
  };
  let out = '';
  for (let i = 0; i < 24; i++) out += map[state[i]];
  return out;
}

// Lazy-built table of all states within depth 5 of solved (only ~14,000 states, takes ~15ms once)
let backTable = null; // Map<encodedString, moveToNextCloserToSolved>

function ensureBackTable() {
  if (backTable) return backTable;
  backTable = new Map();
  // Canonical solved state: U='0', R='1', F='2', D='3', L='4', B='5'
  const solved = [];
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) solved.push(String(f));
  }
  const solvedKey = solved.join('');
  backTable.set(solvedKey, '');

  let frontier = [{ state: solved, lastFace: '' }];
  for (let depth = 1; depth <= 5; depth++) {
    const next = [];
    for (const node of frontier) {
      for (const mv of MOVES_URF) {
        if (mv[0] === node.lastFace) continue;
        const ns = applyMove2x2(node.state, mv);
        const key = ns.join('');
        if (!backTable.has(key)) {
          // To get from ns back to node.state (closer to solved), apply invertMove(mv)
          backTable.set(key, invertMove(mv));
          if (depth < 5) next.push({ state: ns, lastFace: mv[0] });
        }
      }
    }
    frontier = next;
  }
  return backTable;
}

function traceBack(table, startState) {
  const moves = [];
  let cur = startState.slice();
  let key = cur.join('');
  while (true) {
    const mv = table.get(key);
    if (!mv) break;
    moves.push(mv);
    cur = applyMove2x2(cur, mv);
    key = cur.join('');
  }
  return moves;
}

export function solve2x2Optimal(state) {
  const v = validate2x2(state);
  if (!v.valid) throw new Error(v.reason);
  if (isSolved2x2(state)) return [];

  const table = ensureBackTable();

  // Convert input state to canonical '0'..'5' relative to DBL
  const startKey = encodeRelative(state);
  const startCanon = startKey.split('');

  if (table.has(startKey)) {
    return traceBack(table, startCanon);
  }

  // Forward BFS up to depth 6 (5 + 6 = 11 = God's number for 2x2 HTM)
  const visited = new Map();
  visited.set(startKey, { parent: null, move: '' });
  let frontier = [{ state: startCanon, key: startKey, lastFace: '' }];

  for (let depth = 1; depth <= 6; depth++) {
    const next = [];
    for (const node of frontier) {
      for (const mv of MOVES_URF) {
        if (mv[0] === node.lastFace) continue;
        const ns = applyMove2x2(node.state, mv);
        const key = ns.join('');
        if (visited.has(key)) continue;
        visited.set(key, { parent: node.key, move: mv });
        if (table.has(key)) {
          // Reconstruct forward path + backward path
          const fwd = [];
          let k = key;
          while (k !== startKey) {
            const info = visited.get(k);
            fwd.push(info.move);
            k = info.parent;
          }
          fwd.reverse();
          const bwd = traceBack(table, ns);
          return simplifyMoves([...fwd, ...bwd]);
        }
        if (depth < 6) {
          next.push({ state: ns, key, lastFace: mv[0] });
        }
      }
    }
    frontier = next;
  }

  throw new Error('Could not find 2x2 solution within 11 moves.');
}

// ============================================================
// 2x2 BEGINNER METHOD SOLVER (Matches Learn Tab!)
// Stage 1: First Layer (White on Bottom, matching side colors)
// Stage 2: Orient Last Layer (Yellow Face on Top using Sune)
// Stage 3: Permute Last Layer (Swap corners with headlights on Left + U align)
// ============================================================
const SUNE = ['R', 'U', "R'", 'U', 'R', 'U2', "R'"];
const CORNER_SWAP = ['R', 'U', "R'", "F'", 'R', 'U', "R'", "U'", "R'", 'F', 'R2', "U'", "R'", "U'"];

function solveWhiteBottom2x2(state) {
  const v = validate2x2(state);
  if (!v.valid) throw new Error(v.reason);
  if (isSolved2x2(state)) return [];

  let cur = state.slice();
  const stages = [];

  // Determine which color is on bottom (D): prefer White ('W')!
  // First, check if White is already at DBL or move a White corner to DBL?
  // Even simpler and matches what Nivaan does: put the White layer on D (bottom), Yellow on U (top)!
  // Let's find the shortest setup (0..2 moves) to get one White corner into DBL with White on D (index 14),
  // then solve the remaining 3 White corners into DLF, DFR, DRB using right/front triggers!
  const stage1 = [];
  const push1 = (mvs) => {
    for (const m of mvs) {
      stage1.push(m);
      cur = applyMove2x2(cur, m);
    }
  };

  // Step 1a: Place any White corner at DBL with White on D (idx 14) via tiny BFS (<= 3 moves)
  if (cur[14] !== 'W') {
    const q = [{ s: cur, path: [] }];
    const seen = new Set([cur.join('')]);
    const allMoves = ['U', "U'", 'U2', 'D', "D'", 'D2', 'R', "R'", 'R2', 'L', "L'", 'L2', 'F', "F'", 'F2', 'B', "B'", 'B2'];
    let found = null;
    while (q.length && !found) {
      const { s, path } = q.shift();
      if (path.length >= 3) continue;
      for (const mv of allMoves) {
        const ns = applyMove2x2(s, mv);
        const k = ns.join('');
        if (seen.has(k)) continue;
        seen.add(k);
        const np = [...path, mv];
        if (ns[14] === 'W') { found = np; break; }
        q.push({ s: ns, path: np });
      }
    }
    if (found) push1(found);
  }

  // Now DBL has White on D (14), and side colors cB = cur[23], cL = cur[18].
  // So the target solved cube for this orientation is targetSolvedForDBL(cur)!
  const target = targetSolvedForDBL(cur);

  // Step 1b: Solve the remaining 3 bottom corners (DLF, DFR, DRB) one by one keeping solved D corners intact
  // Using short BFS over {U, R, F, L, B} (never breaking solved D corners) — gives clean, natural beginner-style inserts!
  const bottomSlots = [
    { name: 'DLF', idxs: [12, 19, 10] },
    { name: 'DFR', idxs: [13, 11, 6] },
    { name: 'DRB', idxs: [15, 7, 22] },
  ];
  const solvedSlots = [{ idxs: [14, 23, 18] }];

  const slotMatches = (s, slot) => slot.idxs.every(i => s[i] === target[i]);

  for (const slot of bottomSlots) {
    if (!slotMatches(cur, slot)) {
      // BFS with URF (plus L if DLF) up to depth 7
      const movesAllowed = slot.name === 'DLF'
        ? ['U', "U'", 'U2', 'F', "F'", 'F2', 'L', "L'", 'L2', 'R', "R'", 'R2']
        : ['U', "U'", 'U2', 'R', "R'", 'R2', 'F', "F'", 'F2'];
      const q = [{ s: cur, path: [], last: '' }];
      const seen = new Set([cur.join('')]);
      let found = null;
      while (q.length && !found) {
        const { s, path, last } = q.shift();
        if (path.length >= 8) continue;
        for (const mv of movesAllowed) {
          if (mv[0] === last) continue;
          const ns = applyMove2x2(s, mv);
          const k = ns.join('');
          if (seen.has(k)) continue;
          seen.add(k);
          const np = [...path, mv];
          if (slotMatches(ns, slot) && solvedSlots.every(sl => slotMatches(ns, sl))) {
            found = np;
            break;
          }
          q.push({ s: ns, path: np, last: mv[0] });
        }
      }
      if (found) push1(found);
    }
    solvedSlots.push(slot);
  }

  const s1Clean = simplifyMoves(stage1);
  if (s1Clean.length) {
    stages.push({
      id: 'first-layer',
      title: '1. First Layer (White)',
      tip: 'Put all 4 white corners on the bottom with matching side colors.',
      moves: s1Clean,
    });
  }

  // Stage 2: Orient Last Layer (Yellow Face on Top using Sune!)
  const stage2 = [];
  const push2 = (mvs) => {
    for (const m of mvs) {
      stage2.push(m);
      cur = applyMove2x2(cur, m);
    }
  };
  const topColor = target[0]; // 'Y'
  const countTop = (s) => [0, 1, 2, 3].filter(i => s[i] === topColor).length;

  let guard = 0;
  while (countTop(cur) < 4 && guard++ < 8) {
    const cnt = countTop(cur);
    if (cnt === 1) {
      // Put the 1 solved Yellow corner at Front-Left (index 2)
      let uTurns = 0;
      while (cur[2] !== topColor && uTurns < 4) { push2(['U']); uTurns++; }
    } else if (cnt === 0) {
      // Put a Yellow sticker facing Left on Back-Left/Front-Left (index 16 or 17)
      let uTurns = 0;
      while (cur[17] !== topColor && cur[16] !== topColor && uTurns < 4) { push2(['U']); uTurns++; }
    } else if (cnt === 2) {
      // Put a Yellow sticker facing Front at Front-Left (index 8)
      let uTurns = 0;
      while (cur[8] !== topColor && uTurns < 4) { push2(['U']); uTurns++; }
    }
    push2(SUNE);
  }

  const s2Clean = simplifyMoves(stage2);
  if (s2Clean.length) {
    stages.push({
      id: 'yellow-face',
      title: '2. Yellow Face (Sune)',
      tip: 'Use Sune (R U R\' U R U2 R\') until the whole top face is Yellow!',
      moves: s2Clean,
    });
  }

  // Stage 3: Permute Last Layer (Headlights on Left + Corner Swap + U align)
  const stage3 = [];
  const push3 = (mvs) => {
    for (const m of mvs) {
      stage3.push(m);
      cur = applyMove2x2(cur, m);
    }
  };

  // Helper: check if all 4 top side pairs match (i.e. solved up to U turn)
  const topPermSolved = (s) =>
    s[8] === s[9] && s[4] === s[5] && s[20] === s[21] && s[16] === s[17];

  let pGuard = 0;
  while (!topPermSolved(cur) && pGuard++ < 4) {
    // Look for headlights (a face with matching top 2 stickers) and put them on Left (16 === 17)
    let foundHeadlights = false;
    for (let t = 0; t < 4; t++) {
      if (cur[16] === cur[17]) { foundHeadlights = true; break; }
      push3(['U']);
    }
    // If no headlights (diagonal swap), CORNER_SWAP creates headlights!
    push3(CORNER_SWAP);
  }

  // Final U alignment
  let alignGuard = 0;
  while (!isSolved2x2(cur) && alignGuard++ < 4) {
    push3(['U']);
  }

  const s3Clean = simplifyMoves(stage3);
  if (s3Clean.length) {
    stages.push({
      id: 'finish-corners',
      title: '3. Finish the Top Corners',
      tip: 'Put matching "headlights" on the Left, run Corner Swap, and align the top!',
      moves: s3Clean,
    });
  }

  if (!isSolved2x2(cur)) {
    throw new Error('2x2 beginner solver did not reach solved state.');
  }

  return stages;
}

export function solve2x2Beginner(state) {
  const v = validate2x2(state);
  if (!v.valid) throw new Error(v.reason);
  if (isSolved2x2(state)) return [];
  const stages = solveWhiteBottom2x2(flipCube(2, state));
  return withWhiteFirstFlip(2, stages, ['first-layer']);
}
