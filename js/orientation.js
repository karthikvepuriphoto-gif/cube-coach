
// Whole-cube 180° flip around the Front-to-Back axis (z2).
// Green stays in front; top/bottom and left/right swap.
import { FACES, createSolved, applyMove } from './cube-model.js';

export const FLIP = 'Flip';
const FLIP_FACE = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'F', B: 'B' };

export function flipMove(move) {
  if (!move) return move;
  if (move === FLIP) return FLIP;
  return FLIP_FACE[move[0]] + move.slice(1);
}

function coords(N, face, row, col) {
  const m = N - 1, v = m / 2;
  // Use doubled coordinates so both sizes share the same proportions.
  let x, y, z;
  switch (face) {
    case 'U': x = col; y = m; z = row; break;
    case 'R': x = m; y = m - row; z = m - col; break;
    case 'F': x = col; y = m - row; z = m; break;
    case 'D': x = col; y = 0; z = m - row; break;
    case 'L': x = 0; y = m - row; z = col; break;
    case 'B': x = m - col; y = m - row; z = 0; break;
  }
  return { pos: [x, y, z], normal: {
    U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1],
    D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1]
  }[face] };
}

const maps = {};
function flipMap(N) {
  if (maps[N]) return maps[N];
  const m = N - 1;
  const keys = {};
  for (let f = 0; f < 6; f++) for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const k = coords(N, FACES[f], r, c);
    keys[JSON.stringify(k)] = f * N * N + r * N + c;
  }
  const map = new Array(6 * N * N);
  for (let f = 0; f < 6; f++) for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const k = coords(N, FACES[f], r, c);
    const dest = { pos: [m - k.pos[0], m - k.pos[1], k.pos[2]], normal: k.normal.map((n, i) => i < 2 && n ? -n : n) };
    const idx = f * N * N + r * N + c;
    map[idx] = keys[JSON.stringify(dest)];
  }
  maps[N] = map;
  return map;
}

export function flipCube(size, state) {
  const map = flipMap(size);
  const out = new Array(state.length);
  for (let i = 0; i < state.length; i++) out[map[i]] = state[i];
  return out;
}

export function createYellowTopSolved(size) {
  return flipCube(size, createSolved(size));
}

// Convert a solution computed with white at the bottom into one that builds
// the white layer on top, then flips to finish with yellow on top.
export function withWhiteFirstFlip(size, stages, firstIds) {
  const out = [];
  let flipped = false;
  for (const st of stages) {
    if (firstIds.includes(st.id)) {
      out.push({
        ...st,
        tip: st.id === 'white-cross'
          ? 'Keep White on Top. Match each white edge with its side center.'
          : 'Keep White on Top and finish the white layer so all the side colors match.',
        moves: st.moves.map(flipMove),
      });
    } else {
      if (!flipped) {
        out.push({
          id: 'flip',
          title: 'Flip it!',
          tip: 'Flip it! White goes to the bottom. Keep the same front color facing you; Yellow is now on top.',
          moves: [FLIP],
        });
        flipped = true;
      }
      out.push(st);
    }
  }
  return out;
}

export function applySolutionMove(size, state, move) {
  return move === FLIP ? flipCube(size, state) : applyMove(size, state, move);
}

export function applySolution(size, state, moves) {
  let s = state.slice();
  for (const m of moves) s = applySolutionMove(size, s, m);
  return s;
}
