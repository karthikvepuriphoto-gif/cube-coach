// Cube Coach — Step-by-Step 3x3 & 2x2 Beginner Lessons
// Every lesson's setupState is built by applying invertMoves(demoMoves) from a solved cube,
// so watching the demo or completing "Try It!" lands cleanly on the solved goal!
import { FLIP, createYellowTopSolved, flipCube, applySolution } from "./orientation.js";
import { invertMoves, createSolved, applyMoves } from './cube-model.js';

function svgGrid3(cells, caption) {
  const palette = {
    Y: '#FACC15', W: '#FFFFFF', G: '#16A34A', B: '#2563EB', O: '#F97316', R: '#DC2626', X: '#CBD5E1',
  };
  let rects = '';
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const col = palette[cells[r * 3 + c]] || '#CBD5E1';
      rects += `<rect x="${6 + c * 22}" y="${6 + r * 22}" width="19" height="19" rx="4" fill="${col}" stroke="#1E293B" stroke-width="1.6"/>`;
    }
  }
  return `<figure class="case-pic"><svg viewBox="0 0 76 76" width="72" height="72" aria-label="${caption}">${rects}</svg><figcaption>${caption}</figcaption></figure>`;
}

function svgGrid2(cells, caption) {
  const palette = {
    Y: '#FACC15', W: '#FFFFFF', G: '#16A34A', B: '#2563EB', O: '#F97316', R: '#DC2626', X: '#CBD5E1',
  };
  let rects = '';
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      const col = palette[cells[r * 2 + c]] || '#CBD5E1';
      rects += `<rect x="${8 + c * 30}" y="${8 + r * 30}" width="26" height="26" rx="5" fill="${col}" stroke="#1E293B" stroke-width="1.8"/>`;
    }
  }
  return `<figure class="case-pic"><svg viewBox="0 0 74 74" width="70" height="70" aria-label="${caption}">${rects}</svg><figcaption>${caption}</figcaption></figure>`;
}

export const LESSONS_3x3 = [
  {
    id: "3x3-1-notation",
    size: 3,
    stepNum: 1,
    badge: "Notation Pro",
    title: "Meet the Cube Moves",
    shortDesc: "Learn what R, U, F, prime ('), and 2 mean!",
    explanation:
      "Every face has a 1-letter name: U (Up/Top), D (Down/Bottom), R (Right), L (Left), F (Front), and B (Back). A plain letter means turn that face clockwise 90°. An apostrophe like R' (R prime) means counter-clockwise! A 2 like U2 means a half-turn (180°).",
    memoryPhrase: "Plain = Clockwise · Prime (') = Backwards · 2 = Double spin!",
    casesHtml:
      svgGrid3("YYYYYYYYY", "U = Top (Yellow)") +
      svgGrid3("GGGGGGGGG", "F = Front (Green)") +
      svgGrid3("OOOOOOOOO", "R = Right (Orange)"),
    algorithm: ["R", "U", "R'", "U'"],
    demoMoves: ["R", "U", "R'", "U'"],
    setupMoves: invertMoves(["R", "U", "R'", "U'"]),
    practiceHint: "Try the famous 4-move combo: R, U, R', U'!",
    allowedFaces: ["U", "R", "F", "L"],
  },
  {
    id: "3x3-2-white-cross",
    size: 3,
    stepNum: 2,
    badge: "Daisy Master",
    title: "Daisy & White Cross",
    shortDesc: "Put 4 white petals around Yellow, then flip them down!",
    explanation:
      "Hold Yellow on Top and White on Bottom. First make a Daisy on top: 4 white edge petals around the Yellow center. Then spin the Top (U) until a white petal's side color matches its center sticker, and do a double turn (like F2) to send it down to the White Cross!",
    memoryPhrase: "Match the side color with its center, then FLIP IT DOWN (F2)!",
    casesHtml:
      svgGrid3("XWXXYXXWX", "Daisy on Yellow") +
      svgGrid3("XWXWWWXWX", "White Cross on Bottom"),
    algorithm: ["U", "F2", "U", "R2"],
    demoMoves: ["U", "F2", "U", "R2"],
    setupMoves: invertMoves(["U", "F2", "U", "R2"]),
    practiceHint: "Match the Green-White petal with Green (U), flip it down (F2), then match Orange-White (U) and flip it down (R2)!",
    allowedFaces: ["U", "R", "F", "L", "B"],
  },
  {
    id: "3x3-3-white-corners",
    size: 3,
    stepNum: 3,
    badge: "Layer 1 Hero",
    title: "White Corners (First Layer)",
    shortDesc: "Drop all 4 white corners into the bottom using the Right Trigger.",
    explanation:
      "Find a corner in the top layer that has White on it. Spin the Top (U) so that corner sits right above where it belongs (between its two matching side centers). Now repeat the 4-move Right Trigger (R U R' U') until the white corner drops neatly into the bottom!",
    memoryPhrase: "Right Trigger: Up, Left, Down, Right (R U R' U')!",
    casesHtml:
      svgGrid3("XXXXXXXXW", "Corner above slot") +
      svgGrid3("WWWWWWWWW", "Full White Layer!"),
    algorithm: ["R", "U", "R'", "U'"],
    demoMoves: ["R", "U", "R'", "U'"],
    setupMoves: invertMoves(["R", "U", "R'", "U'"]),
    practiceHint: "Do the Right Trigger (R U R' U') to click the front-right White corner into place!",
    allowedFaces: ["U", "R", "F"],
  },
  {
    id: "3x3-4-middle-layer",
    size: 3,
    stepNum: 4,
    badge: "Middle Ninja",
    title: "Middle Layer Edges",
    shortDesc: "Slide the 4 non-yellow edges into the middle row.",
    explanation:
      "Find a top edge with NO Yellow. Spin Top (U) so its front sticker matches the Front center. Look at its top sticker: if it belongs on the Right, push it AWAY first (U), then do Right Trigger and fix the front! If it belongs on the Left, do the mirror move.",
    memoryPhrase: "Push it AWAY (U), Right up, back, down — then scoop the front corner home!",
    casesHtml:
      svgGrid3("XXXGGGGGG", "Matched Front T") +
      svgGrid3("XXXGGOGGO", "Edge slides Right"),
    algorithm: ["U", "R", "U'", "R'", "U'", "F'", "U", "F"],
    demoMoves: ["U", "R", "U'", "R'", "U'", "F'", "U", "F"],
    setupMoves: invertMoves(["U", "R", "U'", "R'", "U'", "F'", "U", "F"]),
    practiceHint: "Practice inserting the Green-Orange edge into the front-right slot!",
    allowedFaces: ["U", "R", "F", "L"],
  },
  {
    id: "3x3-5-yellow-cross",
    size: 3,
    stepNum: 5,
    badge: "Cross Crafter",
    title: "Yellow Cross",
    shortDesc: "Turn Dot → L-shape → Line → Yellow Cross on top.",
    explanation:
      "Look only at the Yellow center and 4 Yellow top edges. If you see a Dot, do the move once to get an L-shape. Put the L-shape in the Back-Left (like 9 o'clock) and do it to get a horizontal Line. Hold the Line flat (Left-to-Right) and do it one last time for the Yellow Cross!",
    memoryPhrase: "Front turn (F), Right Trigger (R U R' U'), Front back (F')!",
    casesHtml:
      svgGrid3("XXXXYXXXX", "1. Dot") +
      svgGrid3("XYXYYXXXX", "2. L (Back-Left)") +
      svgGrid3("XXXYYYXXX", "3. Flat Line") +
      svgGrid3("XYXYYYXYX", "4. Yellow Cross!"),
    algorithm: ["F", "R", "U", "R'", "U'", "F'"],
    demoMoves: ["F", "R", "U", "R'", "U'", "F'"],
    setupMoves: invertMoves(["F", "R", "U", "R'", "U'", "F'"]),
    practiceHint: "Turn the horizontal Yellow Line into a full Yellow Cross!",
    allowedFaces: ["U", "R", "F"],
  },
  {
    id: "3x3-6-yellow-face",
    size: 3,
    stepNum: 6,
    badge: "Sune Master",
    title: "Yellow Face (Sune)",
    shortDesc: "Make the entire top face bright Yellow using Sune!",
    explanation:
      "Count how many Yellow corners are on top. If you see 1 Yellow corner (looks like a little Fish!), point the fish's nose to the Front-Left and run Sune. If you see 0 corners, put a Yellow sticker facing Left. If you see 2 corners, put a Yellow sticker facing Front on the left. Repeat Sune until the whole top is Yellow!",
    memoryPhrase: "Sune: Up, Left, Down, Left, Up, Spin-Spin, Down! (R U R' U R U2 R')",
    casesHtml:
      svgGrid3("XYXYYYYYX", "Fish (Nose Front-Left)") +
      svgGrid3("YYYYYYYYY", "Full Yellow Face!"),
    algorithm: ["R", "U", "R'", "U", "R", "U2", "R'"],
    demoMoves: ["R", "U", "R'", "U", "R", "U2", "R'"],
    setupMoves: invertMoves(["R", "U", "R'", "U", "R", "U2", "R'"]),
    practiceHint: "Run Sune (R U R' U R U2 R') on the Fish to paint the whole top Yellow!",
    allowedFaces: ["U", "R"],
  },
  {
    id: "3x3-7-yellow-corners",
    size: 3,
    stepNum: 7,
    badge: "Corner Champ",
    title: "Yellow Corner Positions",
    shortDesc: "Match all 4 top corners with the Headlights move.",
    explanation:
      "Look around the top side stickers for two matching corners on the same side — we call those Headlights! Turn Top (U) to put the Headlights on your LEFT side, then run the Corner Swap. If you have no headlights yet, run Corner Swap once from any angle and headlights will appear!",
    memoryPhrase: "Headlights on the Left — swap the two Right corners!",
    casesHtml:
      svgGrid3("RXXRXXXXX", "Headlights on Left") +
      svgGrid3("YYYYYYYYY", "All 4 Corners Matched!"),
    algorithm: ["R", "U", "R'", "F'", "R", "U", "R'", "U'", "R'", "F", "R2", "U'", "R'", "U'"],
    demoMoves: ["R", "U", "R'", "F'", "R", "U", "R'", "U'", "R'", "F", "R2", "U'", "R'", "U'"],
    setupMoves: invertMoves(["R", "U", "R'", "F'", "R", "U", "R'", "U'", "R'", "F", "R2", "U'", "R'", "U'"]),
    practiceHint: "Follow the highlighted move buttons to run the Corner Swap!",
    allowedFaces: ["U", "R", "F"],
  },
  {
    id: "3x3-8-yellow-edges",
    size: 3,
    stepNum: 8,
    badge: "3×3 Cube Champion",
    title: "Yellow Edges (Final Step!)",
    shortDesc: "Cycle the last 3 edges to solve the whole 3×3 cube!",
    explanation:
      "You're almost done! Look for one side that is already completely solved and turn the cube so that solved side is in the BACK. Now run the Edge Cycle (F2 U L R' F2 L' R U F2). If no side is solved yet, run it once to create a solved side, put it in the Back, and run it once more — SOLVED!",
    memoryPhrase: "Solved side in the Back! Front-2, Up, Both-Down, Front-2, Both-Up, Up, Front-2!",
    casesHtml:
      svgGrid3("BBBBBBBBB", "Solved Side in Back") +
      svgGrid3("YYYYYYYYY", "CUBE SOLVED!"),
    algorithm: ["F2", "U", "L", "R'", "F2", "L'", "R", "U", "F2"],
    demoMoves: ["F2", "U", "L", "R'", "F2", "L'", "R", "U", "F2"],
    setupMoves: invertMoves(["F2", "U", "L", "R'", "F2", "L'", "R", "U", "F2"]),
    practiceHint: "Run the final Edge Cycle to solve the entire 3×3 Rubik's Cube!",
    allowedFaces: ["U", "R", "L", "F"],
  },
];

export const LESSONS_2x2 = [
  {
    id: "2x2-1-notation",
    size: 2,
    stepNum: 1,
    badge: "2×2 Explorer",
    title: "2×2 Moves (Only 3 Faces!)",
    shortDesc: "Master R, U, and F — the only moves you need for 2×2.",
    explanation:
      "A 2×2 cube is made of 8 corners and NO centers or edges! Even better: you can solve the entire 2×2 using just three faces: R (Right), U (Top), and F (Front). Plain = clockwise, Prime (') = backwards, 2 = half-turn!",
    memoryPhrase: "Just R, U, and F — three faces to rule the 2×2!",
    casesHtml:
      svgGrid2("YYYY", "U = Top") +
      svgGrid2("GGGG", "F = Front") +
      svgGrid2("OOOO", "R = Right"),
    algorithm: ["R", "U", "R'", "U'"],
    demoMoves: ["R", "U", "R'", "U'"],
    setupMoves: invertMoves(["R", "U", "R'", "U'"]),
    practiceHint: "Tap R, U, R', U' to practice the Right Trigger on 2×2!",
    allowedFaces: ["U", "R", "F"],
  },
  {
    id: "2x2-2-first-layer",
    size: 2,
    stepNum: 2,
    badge: "White Layer Pro",
    title: "First Layer (White Bottom)",
    shortDesc: "Build the entire White bottom layer with matching sides.",
    explanation:
      "Put one White corner on the bottom-back-left. For each remaining White corner, spin Top (U) to park it right above its empty bottom slot so its side colors match the neighbor corner, then repeat the Right Trigger (R U R' U') until White sits neatly on the bottom!",
    memoryPhrase: "Park above the slot, then Right Trigger: Up, Left, Down, Right!",
    casesHtml:
      svgGrid2("XXWX", "Corner above slot") +
      svgGrid2("WWWW", "White Layer Done!"),
    algorithm: ["R", "U", "R'", "U'"],
    demoMoves: ["R", "U", "R'", "U'"],
    setupMoves: invertMoves(["R", "U", "R'", "U'"]),
    practiceHint: "Use the Right Trigger (R U R' U') to drop the last White corner in!",
    allowedFaces: ["U", "R", "F"],
  },
  {
    id: "2x2-3-yellow-face",
    size: 2,
    stepNum: 3,
    badge: "2×2 Sune Star",
    title: "Yellow Top Face (Sune)",
    shortDesc: "Turn the entire top face Yellow with Sune!",
    explanation:
      "Just like on the 3×3! Count the Yellow stickers on Top: if there is 1, put it at Front-Left. If 0, put a Yellow sticker facing Left. If 2, put a Yellow sticker facing Front on the left. Run Sune (R U R' U R U2 R') until all 4 top stickers are Yellow!",
    memoryPhrase: "Sune: Up, Left, Down, Left, Up, Spin-Spin, Down!",
    casesHtml:
      svgGrid2("XXYX", "1 Yellow at Front-Left") +
      svgGrid2("YYYY", "All Yellow on Top!"),
    algorithm: ["R", "U", "R'", "U", "R", "U2", "R'"],
    demoMoves: ["R", "U", "R'", "U", "R", "U2", "R'"],
    setupMoves: invertMoves(["R", "U", "R'", "U", "R", "U2", "R'"]),
    practiceHint: "Run Sune (R U R' U R U2 R') to turn all 4 top stickers Yellow!",
    allowedFaces: ["U", "R"],
  },
  {
    id: "2x2-4-finish-corners",
    size: 2,
    stepNum: 4,
    badge: "2×2 Cube Champion",
    title: "Permute Top Corners (Finish!)",
    shortDesc: "Put matching headlights on the Left and finish the 2×2!",
    explanation:
      "Look around the top layer for two matching side stickers (Headlights). Spin Top (U) to put the Headlights on the LEFT, then run the Corner Swap! If you don't see headlights yet, run Corner Swap once from any angle to make them appear, then put them on the Left and run it again!",
    memoryPhrase: "Headlights on Left → Corner Swap → Align Top → SOLVED!",
    casesHtml:
      svgGrid2("RXRX", "Headlights on Left") +
      svgGrid2("YYYY", "2×2 SOLVED!"),
    algorithm: ["R", "U", "R'", "F'", "R", "U", "R'", "U'", "R'", "F", "R2", "U'", "R'", "U'"],
    demoMoves: ["R", "U", "R'", "F'", "R", "U", "R'", "U'", "R'", "F", "R2", "U'", "R'", "U'"],
    setupMoves: invertMoves(["R", "U", "R'", "F'", "R", "U", "R'", "U'", "R'", "F", "R2", "U'", "R'", "U'"]),
    practiceHint: "Follow the highlighted move buttons to finish the 2×2 cube!",
    allowedFaces: ["U", "R", "F"],
  },
];

export function getLessonsForSize(size) {
  return size === 2 ? LESSONS_2x2 : LESSONS_3x3;
}

// Lesson orientation: build White on top, then flip White to the bottom.
const byId = Object.fromEntries([...LESSONS_3x3, ...LESSONS_2x2].map(l => [l.id, l]));
function setLessonMoves(l, moves) {
  l.algorithm = moves.slice();
  l.demoMoves = moves.slice();
  l.setupMoves = invertMoves(moves.filter(m => m !== FLIP));
}

Object.assign(byId["3x3-1-notation"], {
  explanation: byId["3x3-1-notation"].explanation + " Start with White on Top and Green facing you. Red is on your Right.",
  casesHtml: svgGrid3("WWWWWWWWW", "U = Top (White)") + svgGrid3("GGGGGGGGG", "F = Front (Green)") + svgGrid3("RRRRRRRRR", "R = Right (Red)"),
});

const cross = byId["3x3-2-white-cross"];
setLessonMoves(cross, ["D", "F2", "R2"]);
Object.assign(cross, {
  shortDesc: "Lift 4 white edges up to make a White Cross on top!",
  explanation: "Hold White on Top and Green facing you. First make a Daisy on the bottom: 4 white edges around the Yellow center (drag the cube to look underneath). Turn the Bottom (D) until a white edge matches its side center, then turn that side twice (like F2) to lift it up. Do this for all 4 white edges!",
  memoryPhrase: "Match the white edge, then lift it up: F2, R2!",
  casesHtml: svgGrid3("XWXXYXXWX", "Daisy around Yellow") + svgGrid3("XWXWWWXWX", "White Cross on Top"),
  practiceHint: "Turn D to match the White-Green and White-Red edges with their centers, then lift them with F2 and R2!",
  allowedFaces: ["U", "D", "R", "F", "L", "B"],
});

const lift = ["R'", "D'", "R", "D"];
const corners = byId["3x3-3-white-corners"];
setLessonMoves(corners, lift);
Object.assign(corners, {
  shortDesc: "Lift all 4 white corners onto the top using one 4-move trick.",
  explanation: "Keep White on Top. Find a White corner on the bottom. Turn the Bottom (D) so that corner sits right below where it belongs, between its two matching side centers. Turn the whole cube so that spot is at the front-right, keeping White on top. Repeat R' D' R D until the white corner clicks into the top. When the whole white layer is done, flip the cube so White goes to the bottom!",
  memoryPhrase: "Right up, Bottom back, Right down, Bottom forward: lift the White corner!",
  casesHtml: svgGrid3("XWXWWWXWX", "White Cross on Top") + svgGrid3("WWWWWWWWW", "Full White Layer!"),
  practiceHint: "Do R' D' R D to lift the front-right White corner onto the top!",
  allowedFaces: ["D", "R", "F"],
});

const middle = byId["3x3-4-middle-layer"];
middle.demoMoves = [FLIP, ...middle.algorithm];
middle.practiceHint = "Flip it! White goes to the bottom. Then insert the Green-Orange edge into the front-right slot!";

Object.assign(byId["2x2-1-notation"], {
  explanation: "A 2×2 cube is made of 8 corners and no centers or edges! Start with White on Top and Green facing you. Red is on your Right. R (Right), U (Top), and F (Front), together with their opposites when you flip, can solve it. Plain = clockwise, Prime (') = backwards, 2 = half-turn!",
  casesHtml: svgGrid2("WWWW", "U = Top (White)") + svgGrid2("GGGG", "F = Front (Green)") + svgGrid2("RRRR", "R = Right (Red)"),
});

const first2 = byId["2x2-2-first-layer"];
setLessonMoves(first2, lift);
Object.assign(first2, {
  title: "First Layer (White Top)",
  shortDesc: "Build the entire White top layer with matching sides.",
  explanation: "Hold White on Top. For each White corner on the bottom, turn the Bottom (D) to park it right below its empty top slot, between matching side colors. Put that spot at the front-right and repeat R' D' R D until the White corner is on top. When all 4 are done, flip the cube so White goes to the bottom!",
  memoryPhrase: "Park below the slot, then lift: R' D' R D!",
  casesHtml: svgGrid2("WWWX", "One White corner missing") + svgGrid2("WWWW", "White Layer Done!"),
  practiceHint: "Do R' D' R D to lift the last White corner onto the top!",
  allowedFaces: ["D", "R", "F"],
});

const yellow2 = byId["2x2-3-yellow-face"];
yellow2.demoMoves = [FLIP, ...yellow2.algorithm];
yellow2.practiceHint = "Flip it! White goes to the bottom. Then run Sune (R U R' U R U2 R') to turn all 4 top stickers Yellow!";

for (const l of [...LESSONS_3x3, ...LESSONS_2x2]) {
  const firstFlip = l.size === 3 ? 4 : 3;
  l.yellowTop = l.stepNum >= firstFlip;
}

export function lessonStartState(l) {
  const base = l.yellowTop ? createYellowTopSolved(l.size) : createSolved(l.size);
  const s = applyMoves(l.size, base, l.setupMoves);
  return l.demoMoves[0] === FLIP ? flipCube(l.size, s) : s;
}

export function lessonStateAfter(l, count) {
  return applySolution(l.size, lessonStartState(l), l.demoMoves.slice(0, count));
}
