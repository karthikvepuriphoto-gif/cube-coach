// Cube Coach — 3x3 Beginner Layer-by-Layer Solver (Matches Learn Tab!)
// Convention: Yellow on U (Top), White on D (Bottom), Green on F, Orange on R, Blue on B, Red on L
// Works for ANY valid 3x3 cube state by reading each face's center color dynamically.
import { flipCube, withWhiteFirstFlip } from './orientation.js';
import {
  applyMove3x3, applyMoves3x3, isSolved3x3, simplifyMoves, validate3x3,
} from './cube-model.js';

// Rotate a move sequence around the Y axis (so an algorithm written for Front works on R, B, or L)
// times = 1 maps F->R, R->B, B->L, L->F (i.e. looking at the R face as the new Front)
const Y_MAP = { F: 'R', R: 'B', B: 'L', L: 'F', U: 'U', D: 'D' };
function rotY(moves, times) {
  const t = ((times % 4) + 4) % 4;
  if (t === 0) return moves.slice();
  return moves.map(mv => {
    let f = mv[0];
    for (let i = 0; i < t; i++) f = Y_MAP[f];
    return f + mv.slice(1);
  });
}

const RIGHT_TRIGGER = ['R', 'U', "R'", "U'"];
const WHITE_TOP_CORNER = ["L'", "U'", 'L', 'U']; // flipped: R' D' R D
const MID_RIGHT = ['U', 'R', "U'", "R'", "U'", "F'", 'U', 'F'];
const MID_LEFT  = ["U'", "L'", 'U', 'L', 'U', 'F', "U'", "F'"];
const YELLOW_CROSS_ALG = ['F', 'R', 'U', "R'", "U'", "F'"];
const SUNE = ['R', 'U', "R'", 'U', 'R', 'U2', "R'"];
const CORNER_SWAP = ['R', 'U', "R'", "F'", 'R', 'U', "R'", "U'", "R'", 'F', 'R2', "U'", "R'", "U'"];
const EDGE_CYCLE_CW  = ['F2', 'U', 'L', "R'", 'F2', "L'", 'R', 'U', 'F2'];
const EDGE_CYCLE_CCW = ['F2', "U'", 'L', "R'", 'F2', "L'", 'R', "U'", 'F2'];

const ALL_MOVES_3 = [
  'U', "U'", 'U2', 'D', "D'", 'D2',
  'R', "R'", 'R2', 'L', "L'", 'L2',
  'F', "F'", 'F2', 'B', "B'", 'B2',
];

function solveWhiteBottom3x3(state) {
  const v = validate3x3(state);
  if (!v.valid) throw new Error(v.reason);
  if (isSolved3x3(state)) return [];

  let cur = state.slice();
  const cU = cur[4];  // Yellow
  const cR = cur[13]; // Orange
  const cF = cur[22]; // Green
  const cD = cur[31]; // White
  const cL = cur[40]; // Red
  const cB = cur[49]; // Blue

  const stages = [];

  // ========================================================
  // STAGE 1: WHITE CROSS (on Bottom D)
  // ========================================================
  const crossSlots = [
    { dIdx: 28, sIdx: 25, sCol: cF }, // DF
    { dIdx: 32, sIdx: 16, sCol: cR }, // DR
    { dIdx: 34, sIdx: 52, sCol: cB }, // DB
    { dIdx: 30, sIdx: 43, sCol: cL }, // DL
  ];

  const stage1 = [];
  const solvedCross = [];
  const crossMatch = (s, sl) => s[sl.dIdx] === cD && s[sl.sIdx] === sl.sCol;

  for (const slot of crossSlots) {
    if (!crossMatch(cur, slot)) {
      // Short BFS to insert this white edge while preserving already-solved cross edges
      const q = [{ s: cur, path: [], last: '' }];
      // Key only on the 12 edge positions? Even simpler: key on all 24 edge stickers!
      const edgeKey = (s) =>
        s[1]+s[3]+s[5]+s[7]+s[10]+s[12]+s[14]+s[16]+s[19]+s[21]+s[23]+s[25]+
        s[28]+s[30]+s[32]+s[34]+s[37]+s[39]+s[41]+s[43]+s[46]+s[48]+s[50]+s[52];
      const seen = new Set([edgeKey(cur)]);
      let found = null;
      while (q.length && !found) {
        const { s, path, last } = q.shift();
        if (path.length >= 6) continue;
        for (const mv of ALL_MOVES_3) {
          if (mv[0] === last) continue;
          const ns = applyMove3x3(s, mv);
          const k = edgeKey(ns);
          if (seen.has(k)) continue;
          seen.add(k);
          const np = [...path, mv];
          if (crossMatch(ns, slot) && solvedCross.every(sl => crossMatch(ns, sl))) {
            found = np;
            break;
          }
          q.push({ s: ns, path: np, last: mv[0] });
        }
      }
      if (!found) throw new Error('Failed to solve White Cross edge.');
      for (const m of found) {
        stage1.push(m);
        cur = applyMove3x3(cur, m);
      }
    }
    solvedCross.push(slot);
  }
  const s1Clean = simplifyMoves(stage1);
  if (s1Clean.length) {
    stages.push({
      id: 'white-cross',
      title: '1. White Cross',
      tip: 'Put all 4 white edges on the bottom so their side colors match the center stickers.',
      moves: s1Clean,
    });
  }

  // ========================================================
  // STAGE 2: WHITE CORNERS (First Layer) using Right Trigger!
  // ========================================================
  // 4 bottom corner slots, each with its Y-rotation index (0=DFR, 1=DRB, 2=DBL, 3=DLF)
  // For rot=0 (DFR): bottom slot = [29(D), 26(F), 15(R)], top-above slot = [8(U), 9(R), 20(F)]
  const cornerSpecs = [
    { rot: 0, bot: [29, 26, 15], top: [8, 9, 20],   cols: [cD, cF, cR] }, // DFR
    { rot: 1, bot: [35, 17, 51], top: [2, 45, 11],  cols: [cD, cR, cB] }, // DRB
    { rot: 2, bot: [33, 53, 42], top: [0, 36, 47],  cols: [cD, cB, cL] }, // DBL
    { rot: 3, bot: [27, 44, 24], top: [6, 18, 38],  cols: [cD, cL, cF] }, // DLF
  ];

  const hasColors = (arr, cols) => cols.every(c => arr.includes(c));
  const cornerSolved = (s, sp) =>
    s[sp.bot[0]] === sp.cols[0] && s[sp.bot[1]] === sp.cols[1] && s[sp.bot[2]] === sp.cols[2];

  const stage2 = [];
  const push2 = (mvs) => {
    for (const m of mvs) {
      stage2.push(m);
      cur = applyMove3x3(cur, m);
    }
  };

  for (const sp of cornerSpecs) {
    if (cornerSolved(cur, sp)) continue;

    // Check if target corner is currently in one of the 4 bottom slots; if so, pop it out with that slot's Right Trigger
    for (const other of cornerSpecs) {
      const botCols = other.bot.map(i => cur[i]);
      if (hasColors(botCols, sp.cols)) {
        push2(rotY(WHITE_TOP_CORNER, other.rot + 1));
        break;
      }
    }

    // Now the target corner is in the U layer! Rotate U until it's directly above sp (in sp.top)
    let uGuard = 0;
    while (!hasColors(sp.top.map(i => cur[i]), sp.cols) && uGuard++ < 4) {
      push2(['U']);
    }

    // Insert using Right Trigger (1 to 5 times) until cornerSolved!
    let tGuard = 0;
    const trig = rotY(WHITE_TOP_CORNER, sp.rot + 1);
    while (!cornerSolved(cur, sp) && tGuard++ < 6) {
      push2(trig);
    }
    if (!cornerSolved(cur, sp)) throw new Error('Failed to solve White Corner.');
  }

  const s2Clean = simplifyMoves(stage2);
  if (s2Clean.length) {
    stages.push({
      id: 'white-corners',
      title: '2. White Corners (Layer 1)',
      tip: 'Line each white corner above its home and repeat the Right Trigger (R U R\' U\') until it clicks in!',
      moves: s2Clean,
    });
  }

  // ========================================================
  // STAGE 3: MIDDLE LAYER EDGES (Layer 2)
  // ========================================================
  // Middle slots:
  // rot 0: FR [23(F), 12(R)], colors [cF, cR]
  // rot 1: RB [14(R), 48(B)], colors [cR, cB]
  // rot 2: BL [50(B), 39(L)], colors [cB, cL]
  // rot 3: LF [41(L), 21(F)], colors [cL, cF]
  const midSpecs = [
    { rot: 0, slot: [23, 12], cols: [cF, cR] }, // FR
    { rot: 1, slot: [14, 48], cols: [cR, cB] }, // RB
    { rot: 2, slot: [50, 39], cols: [cB, cL] }, // BL
    { rot: 3, slot: [41, 21], cols: [cL, cF] }, // LF
  ];
  // Top edges aligned with each front face (rot 0..3):
  // rot 0 (F): [19(F), 7(U)]
  // rot 1 (R): [10(R), 5(U)]
  // rot 2 (B): [46(B), 1(U)]
  // rot 3 (L): [37(L), 3(U)]
  const topEdgesByRot = [
    [19, 7],  // UF (side=F, top=U)
    [10, 5],  // UR (side=R, top=U)
    [46, 1],  // UB (side=B, top=U)
    [37, 3],  // UL (side=L, top=U)
  ];

  const midSolved = (s, sp) => s[sp.slot[0]] === sp.cols[0] && s[sp.slot[1]] === sp.cols[1];
  const stage3 = [];
  const push3 = (mvs) => {
    for (const m of mvs) {
      stage3.push(m);
      cur = applyMove3x3(cur, m);
    }
  };

  for (const sp of midSpecs) {
    if (midSolved(cur, sp)) continue;

    // If the edge is stuck in any middle slot, pop it out with that slot's MID_RIGHT
    for (const other of midSpecs) {
      const sc = [cur[other.slot[0]], cur[other.slot[1]]];
      if (hasColors(sc, sp.cols)) {
        push3(rotY(MID_RIGHT, other.rot));
        break;
      }
    }

    // Now the edge is in the U layer!
    // Check if its side sticker matches sp.cols[0] (insert RIGHT from face sp.rot)
    // or matches sp.cols[1] (insert LEFT from face (sp.rot + 1) % 4)
    const rightFaceRot = sp.rot;
    const leftFaceRot = (sp.rot + 1) % 4;

    // Rotate U until the target edge is at topEdgesByRot[rightFaceRot]
    let uGuard = 0;
    while (!hasColors(topEdgesByRot[rightFaceRot].map(i => cur[i]), sp.cols) && uGuard++ < 4) {
      push3(['U']);
    }

    const [sideIdx, topIdx] = topEdgesByRot[rightFaceRot];
    if (cur[sideIdx] === sp.cols[0] && cur[topIdx] === sp.cols[1]) {
      // Matches center on rightFaceRot -> insert to the RIGHT!
      push3(rotY(MID_RIGHT, rightFaceRot));
    } else {
      // Rotate U so it aligns with leftFaceRot center, then insert to the LEFT!
      let u2 = 0;
      while (!(cur[topEdgesByRot[leftFaceRot][0]] === sp.cols[1] && cur[topEdgesByRot[leftFaceRot][1]] === sp.cols[0]) && u2++ < 4) {
        push3(['U']);
      }
      push3(rotY(MID_LEFT, leftFaceRot));
    }

    if (!midSolved(cur, sp)) throw new Error('Failed to solve Middle Layer edge.');
  }

  const s3Clean = simplifyMoves(stage3);
  if (s3Clean.length) {
    stages.push({
      id: 'middle-layer',
      title: '3. Middle Layer Edges (Layer 2)',
      tip: 'Match the top edge with its center, then use the Left or Right middle-layer algorithm!',
      moves: s3Clean,
    });
  }

  // ========================================================
  // STAGE 4: YELLOW CROSS (F R U R' U' F')
  // ========================================================
  const stage4 = [];
  const push4 = (mvs) => {
    for (const m of mvs) {
      stage4.push(m);
      cur = applyMove3x3(cur, m);
    }
  };

  let g4 = 0;
  while (g4++ < 6) {
    const uB = cur[1] === cU;
    const uL = cur[3] === cU;
    const uR = cur[5] === cU;
    const uF = cur[7] === cU;
    const count = (uB ? 1 : 0) + (uL ? 1 : 0) + (uR ? 1 : 0) + (uF ? 1 : 0);
    if (count === 4) break;

    if (count === 0) {
      // Dot -> just run algorithm
      push4(YELLOW_CROSS_ALG);
    } else if ((uL && uR) || (uB && uF)) {
      // Line -> align horizontal (uL && uR)
      if (!(uL && uR)) push4(['U']);
      push4(YELLOW_CROSS_ALG);
    } else {
      // L-shape -> align to Back & Left (uB && uL)
      let uG = 0;
      while (!(cur[1] === cU && cur[3] === cU) && uG++ < 4) push4(['U']);
      push4(YELLOW_CROSS_ALG);
    }
  }

  const s4Clean = simplifyMoves(stage4);
  if (s4Clean.length) {
    stages.push({
      id: 'yellow-cross',
      title: '4. Yellow Cross',
      tip: 'Turn Dot → L-shape → Line → Yellow Cross using F R U R\' U\' F\'!',
      moves: s4Clean,
    });
  }

  // ========================================================
  // STAGE 5: YELLOW FACE (Sune: R U R' U R U2 R')
  // ========================================================
  const stage5 = [];
  const push5 = (mvs) => {
    for (const m of mvs) {
      stage5.push(m);
      cur = applyMove3x3(cur, m);
    }
  };

  const countYellowCorners = (s) => [0, 2, 6, 8].filter(i => s[i] === cU).length;
  let g5 = 0;
  while (countYellowCorners(cur) < 4 && g5++ < 8) {
    const cnt = countYellowCorners(cur);
    if (cnt === 1) {
      // Fish: put the 1 Yellow corner at Front-Left (index 6)
      let uG = 0;
      while (cur[6] !== cU && uG++ < 4) push5(['U']);
    } else if (cnt === 0) {
      // Put a Yellow sticker facing Left on L face (index 36 or 38)
      let uG = 0;
      while (cur[36] !== cU && cur[38] !== cU && uG++ < 4) push5(['U']);
    } else if (cnt === 2) {
      // Put a Yellow sticker facing Front at Front-Left (index 18)
      let uG = 0;
      while (cur[18] !== cU && uG++ < 4) push5(['U']);
    }
    push5(SUNE);
  }

  const s5Clean = simplifyMoves(stage5);
  if (s5Clean.length) {
    stages.push({
      id: 'yellow-face',
      title: '5. Yellow Face (Sune)',
      tip: 'Repeat Sune (R U R\' U R U2 R\') until the entire top face is Yellow!',
      moves: s5Clean,
    });
  }

  // ========================================================
  // STAGE 6: YELLOW CORNERS (Headlights on Left + Corner Swap)
  // ========================================================
  const stage6 = [];
  const push6 = (mvs) => {
    for (const m of mvs) {
      stage6.push(m);
      cur = applyMove3x3(cur, m);
    }
  };

  const cornersPermSolved = (s) =>
    s[18] === s[20] && s[9] === s[11] && s[45] === s[47] && s[36] === s[38];

  let g6 = 0;
  while (!cornersPermSolved(cur) && g6++ < 4) {
    // Look for headlights and put them on Left (36 === 38)
    for (let t = 0; t < 4; t++) {
      if (cur[36] === cur[38]) break;
      push6(['U']);
    }
    push6(CORNER_SWAP);
  }

  // Align corners to match centers
  let a6 = 0;
  while (cur[18] !== cF && a6++ < 4) push6(['U']);

  const s6Clean = simplifyMoves(stage6);
  if (s6Clean.length) {
    stages.push({
      id: 'yellow-corners',
      title: '6. Yellow Corners',
      tip: 'Put matching corner "headlights" on the Left and run the Corner Swap!',
      moves: s6Clean,
    });
  }

  // ========================================================
  // STAGE 7: YELLOW EDGES (Final Edge Cycle!)
  // ========================================================
  const stage7 = [];
  const push7 = (mvs) => {
    for (const m of mvs) {
      stage7.push(m);
      cur = applyMove3x3(cur, m);
    }
  };

  let g7 = 0;
  while (!isSolved3x3(cur) && g7++ < 6) {
    // Check if any top side is completely solved (edge matches its two corners)
    // Sides: F(19===18), R(10===9), B(46===45), L(37===36)
    // We want the solved side in the BACK (so EDGE_CYCLE keeps B fixed and cycles F, L, R).
    // Check which rot places the solved bar at B:
    // rot=0 -> B is Back; rot=1 -> L is Back; rot=2 -> F is Back; rot=3 -> R is Back
    let chosenRot = 0;
    if (cur[46] === cur[45]) chosenRot = 0;      // B solved
    else if (cur[37] === cur[36]) chosenRot = 1; // L solved -> rotY(..., 1) puts L at Back!
    else if (cur[19] === cur[18]) chosenRot = 2; // F solved -> rotY(..., 2) puts F at Back!
    else if (cur[10] === cur[9])  chosenRot = 3; // R solved -> rotY(..., 3) puts R at Back!

    // Try CW first; if CCW solves in 1 step, pick CCW!
    const cwMoves = rotY(EDGE_CYCLE_CW, chosenRot);
    const ccwMoves = rotY(EDGE_CYCLE_CCW, chosenRot);
    if (isSolved3x3(applyMoves3x3(cur, ccwMoves))) {
      push7(ccwMoves);
    } else {
      push7(cwMoves);
    }
  }

  const s7Clean = simplifyMoves(stage7);
  if (s7Clean.length) {
    stages.push({
      id: 'yellow-edges',
      title: '7. Yellow Edges (Finish!)',
      tip: 'Put the solved side in the Back and run the Edge Cycle to finish the cube!',
      moves: s7Clean,
    });
  }

  if (!isSolved3x3(cur)) {
    throw new Error('3x3 beginner solver did not reach solved state.');
  }

  return stages;
}

export function solve3x3Beginner(state) {
  const v = validate3x3(state);
  if (!v.valid) throw new Error(v.reason);
  if (isSolved3x3(state)) return [];
  const stages = solveWhiteBottom3x3(flipCube(3, state));
  return withWhiteFirstFlip(3, stages, ['white-cross', 'white-corners']);
}
