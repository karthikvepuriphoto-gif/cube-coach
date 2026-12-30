// Cube Coach — Main Application Controller
import {
  COLORS, COLOR_ORDER, FACES, SOLVED_FACE_COLOR,
  createSolved, applyMove, applyMoves, isSolved,
  describeMove, invertMove, generateScramble, validateCube, nextStickerColor,
} from './cube-model.js';
import { solve2x2Optimal, solve2x2Beginner } from './solver-2x2.js';
import { solve3x3Beginner } from './solver-3x3-beginner.js';
import { Cube3D } from './cube-3d.js';
import { getLessonsForSize, LESSONS_3x3, LESSONS_2x2, lessonStartState, lessonStateAfter } from './lessons-data.js';
import { ENTRY_GUIDE, neighborIndices, faceName } from './entry-guide.js';
import { diagnoseCube } from './diagnostics.js';
import { FLIP, applySolutionMove } from './orientation.js';
import { sound } from './sound.js';

const PROGRESS_KEY = 'cube-coach-progress-v1';
const TIMES_KEY = 'cube-coach-times-v1';
const SPEED_KEY = 'cube-coach-speed-v1';

// ============================================================
// KOCIEMBA WEB WORKER CLIENT (for 3x3 Fastest Solve)
// ============================================================
let kociembaWorker = null;
let kociembaReqId = 0;
const kociembaPending = new Map();

function initKociembaWorker() {
  if (kociembaWorker || typeof Worker === 'undefined') return;
  try {
    kociembaWorker = new Worker('./vendor/worker-kociemba.js');
    kociembaWorker.onmessage = (e) => {
      const msg = e.data || {};
      if (msg.type === 'result' && kociembaPending.has(msg.id)) {
        const { resolve, reject } = kociembaPending.get(msg.id);
        kociembaPending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error));
        else resolve(msg.moves);
      }
    };
    kociembaWorker.onerror = (err) => {
      for (const [, p] of kociembaPending) p.reject(new Error('Solver worker error'));
      kociembaPending.clear();
    };
    // Warm up solver tables in background so first solve is instant!
    kociembaWorker.postMessage({ type: 'init' });
  } catch {
    kociembaWorker = null;
  }
}

function solve3x3KociembaAsync(facelets) {
  initKociembaWorker();
  if (!kociembaWorker) {
    return Promise.reject(new Error('Web Worker not available for Kociemba solver.'));
  }
  return new Promise((resolve, reject) => {
    const id = ++kociembaReqId;
    kociembaPending.set(id, { resolve, reject });
    kociembaWorker.postMessage({ type: 'solve', id, facelets });
  });
}

// ============================================================
// APP STATE
// ============================================================
const app = {
  size: 3,
  tab: 'solver',
  // Solver
  selectedColor: 'W',
  entryMode: 'auto',
  speedSeconds: loadSpeed(),
  autoIdx: null,
  autoTimer: null,
  solPlayToken: 0,
  solNextTick: null,
  guideFace: 'F',
  suspectFace: null,
  inputState: createSolved(3),
  solveMethod: 'optimal', // 'optimal' | 'beginner'
  solutionMoves: [],
  solutionStages: [], // [{ title, tip, startIdx, endIdx }]
  solutionStates: [], // state after k moves (length = moves.length + 1)
  solStep: 0,
  solPlaying: false,
  solPlayTimer: null,
  solSpeed: 1,
  // Learn
  completedLessons: loadProgress(),
  lessonIdx: 0,
  learnMode: 'demo', // 'demo' | 'practice'
  demoStep: 0,
  demoPlaying: false,
  demoTimer: null,
  tryState: null,
  tryHistory: [],
  tryStep: 0,
  tryShowHint: true,
  // Practice
  practiceState: createSolved(3),
  practiceHistory: [],
  practiceScrambled: false,
  currentScramble: [],
  timerRunning: false,
  timerStart: 0,
  timerRaf: null,
  timesBySize: loadTimes(),
};

function normalizeSpeed(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0.5 || n > 4) return 2;
  return Math.round(n * 2) / 2;
}

function loadSpeed() {
  try {
    const raw = localStorage.getItem(SPEED_KEY);
    return raw === null ? 2 : normalizeSpeed(raw);
  } catch {
    return 2;
  }
}

function loadProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

function saveProgress() {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify([...app.completedLessons]));
  } catch {}
}

function loadTimes() {
  try {
    const raw = localStorage.getItem(TIMES_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return { 2: parsed[2] || [], 3: parsed[3] || [] };
  } catch {
    return { 2: [], 3: [] };
  }
}

function saveTimes() {
  try {
    localStorage.setItem(TIMES_KEY, JSON.stringify(app.timesBySize));
  } catch {}
}

// ============================================================
// 3D CUBE INSTANCES (Lazily sized when tab becomes visible)
// ============================================================
let solverCube3D = null;
let learnCube3D = null;
let practiceCube3D = null;

function ensure3DInstances() {
  if (!solverCube3D) {
    solverCube3D = new Cube3D(document.getElementById('solver3d'), {
      size: app.size,
      state: app.inputState,
    });
  }
  if (!learnCube3D) {
    learnCube3D = new Cube3D(document.getElementById('learn3d'), {
      size: app.size,
      state: createSolved(app.size),
      onSwipeMove: (mv) => {
        if (app.tab === 'learn' && app.learnMode === 'practice') {
          handleTryMove(mv);
        }
      },
    });
  }
  if (!practiceCube3D) {
    practiceCube3D = new Cube3D(document.getElementById('practice3d'), {
      size: app.size,
      state: app.practiceState,
      onSwipeMove: (mv) => {
        if (app.tab === 'practice') {
          handlePracticeMove(mv);
        }
      },
    });
  }
}

// ============================================================
// HEADER, TABS & SIZE SWITCH
// ============================================================
function updateStarsPill() {
  const total = LESSONS_3x3.length + LESSONS_2x2.length;
  document.getElementById('starsCount').textContent = `${app.completedLessons.size}/${total}`;
}

function updateSoundIcons() {
  document.getElementById('soundOnIcon').classList.toggle('hidden', !sound.enabled);
  document.getElementById('soundOffIcon').classList.toggle('hidden', sound.enabled);
}

function switchTab(tab) {
  stopAutoCycle();
  app.tab = tab;
  stopSolutionPlayback();
  stopDemoPlayback();

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.panel').forEach((p) => {
    p.classList.toggle('active', p.id === `panel-${tab}`);
  });

  // Resize the newly visible 3D canvas cleanly
  requestAnimationFrame(() => {
    if (tab === 'solver' && solverCube3D) solverCube3D.resize();
    if (tab === 'learn' && learnCube3D) learnCube3D.resize();
    if (tab === 'practice' && practiceCube3D) practiceCube3D.resize();
  });
}

function switchSize(newSize) {
  if (app.size === newSize) return;
  stopAutoCycle();
  app.size = newSize;
  stopSolutionPlayback();
  stopDemoPlayback();
  stopTimer(false);

  document.querySelectorAll('.size-btn').forEach((btn) => {
    const active = Number(btn.dataset.size) === newSize;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  // Reset solver input for new size
  app.inputState = createSolved(newSize);
  hideSolutionPlayer();
  clearSolverError();
  updateSolverGuideText();
  renderPalette();
  renderNet();
  solverCube3D.setSize(newSize, app.inputState);

  // Reset Learn to first lesson of new size
  app.lessonIdx = 0;
  app.learnMode = 'demo';
  learnCube3D.setSize(newSize, createSolved(newSize));
  renderLearnTab();

  // Reset Practice for new size
  app.practiceState = createSolved(newSize);
  app.practiceHistory = [];
  app.practiceScrambled = false;
  practiceCube3D.setSize(newSize, app.practiceState);
  document.getElementById('practiceTitle').textContent = `Virtual ${newSize}×${newSize} Cube`;
  document.getElementById('practiceSolvedBanner').classList.add('hidden');
  renderPracticeKeypad();
  newScramble();
  renderTimerStats();
}

// ============================================================
// SOLVER TAB — PALETTE, 2D NET & VALIDATION
// ============================================================
// ============================================================
// SOLVER TAB — PALETTE, 2D NET & VALIDATION
// ============================================================
const AUTO_GUIDE = '<strong>Tap a sticker to start changing its color.</strong> Tap it again to stop on the right color. Colors that already have all their stickers may be skipped.';
const TAP_GUIDE = '<strong>Tap a sticker to change its color.</strong> Keep tapping until it matches your cube. Colors that already have all their stickers may be skipped.';

function updateSolverGuideText() {
  const guide = document.getElementById('painterGuide');
  const hold = app.size === 3
    ? 'Hold your 3×3 with <strong>White center on Top</strong> and <strong>Green center facing You</strong>. Red is on the Right, and Yellow is on the Bottom.'
    : 'Hold your 2×2 with <strong>White on Top</strong> and <strong>Green facing You</strong>. Red is on the Right, and Yellow is on the Bottom. Keep it steady while you copy each face.';
  const how = app.entryMode === 'palette'
    ? 'Pick a color from the palette, then tap each sticker to paint it.'
    : app.entryMode === 'auto' ? AUTO_GUIDE : TAP_GUIDE;
  guide.innerHTML = hold + ' ' + how;
  updateSolverOrientation(false);
}

function updateSolverOrientation(flipped = false) {
  const tip = document.getElementById('solverOrientTip');
  if (flipped) {
    tip.innerHTML = '<span class="dot dot-y"></span> Yellow Top &middot; White Bottom &middot; Green Front';
  } else if (app.size === 3) {
    tip.innerHTML = '<span class="dot dot-w"></span> White Top &middot; <span class="dot dot-g"></span> Green Front';
  } else {
    tip.innerHTML = '<span class="dot dot-w"></span> White Top &middot; <span class="dot dot-g"></span> Green Front';
  }
  tip.dataset.hold = flipped ? 'yellow-top' : 'white-top';
}

function colorCounts() {
  const counts = { W: 0, Y: 0, G: 0, B: 0, R: 0, O: 0 };
  for (const c of app.inputState) if (counts[c] !== undefined) counts[c]++;
  return counts;
}

function renderPalette() {
  const wrap = document.getElementById('colorPalette');
  const targetPerColor = app.size * app.size;
  const counts = colorCounts();
  const palette = app.entryMode === 'palette';
  wrap.classList.toggle('count-only', !palette);
  wrap.setAttribute('role', palette ? 'radiogroup' : 'list');
  wrap.setAttribute('aria-label', palette ? 'Sticker color palette' : 'Sticker color counts');

  document.querySelectorAll('[data-entry-mode]').forEach((btn) => {
    const active = btn.dataset.entryMode === app.entryMode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  wrap.innerHTML = COLOR_ORDER.map((code) => {
    const info = COLORS[code];
    const cnt = counts[code];
    const cls = cnt === targetPerColor ? 'ok' : cnt > targetPerColor ? 'over' : '';
    const active = palette && app.selectedColor === code ? 'active' : '';
    if (!palette) {
      return `<div class="color-count ${cls}" role="listitem" data-color="${code}" aria-label="${info.name}: ${cnt} of ${targetPerColor}" title="${info.name}">
        <span class="swatch-chip" style="background:${info.hex}"></span>
        <span class="color-count-name">${info.name}</span>
        <span class="swatch-count ${cls}">${cnt}/${targetPerColor}</span>
      </div>`;
    }
    return `
      <button type="button" class="swatch-btn ${active}" data-color="${code}" role="radio" aria-checked="${active ? 'true' : 'false'}">
        <span class="swatch-left">
          <span class="swatch-chip" style="background:${info.hex}"></span>
          <span class="swatch-name">${info.name}</span>
        </span>
        <span class="swatch-count ${cls}">${cnt}/${targetPerColor}</span>
      </button>
    `;
  }).join('');

  wrap.querySelectorAll('.swatch-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.selectedColor = btn.dataset.color;
      sound.click();
      renderPalette();
    });
  });
}

function paintStickerElement(cell, idx) {
  const N = app.size;
  const face = FACES[Math.floor(idx / (N * N))];
  const i = idx % (N * N);
  const col = app.inputState[idx];
  const locked = N === 3 && i === 4;
  cell.style.background = col && COLORS[col] ? COLORS[col].hex : '#CBD5E1';
  cell.dataset.color = col || '';
  cell.setAttribute('aria-label', `${face} sticker ${i + 1}: ${col ? COLORS[col].name : 'blank'}${locked ? ' (locked center)' : ''}`);
}

function markAutoSticker() {
  for (const [selector, attr] of [['#cubeNet .sticker-cell', 'idx'], ['#faceGuide .guide-sticker', 'guideIdx']]) {
    document.querySelectorAll(selector).forEach((el) => {
      const idx = Number(el.dataset[attr]);
      const on = app.autoIdx !== null && idx === app.autoIdx;
      el.classList.toggle('auto-cycling', on);
      if (el.disabled) return;
      if (on) {
        el.setAttribute('aria-pressed', 'true');
        const face = FACES[Math.floor(idx / (app.size * app.size))];
        const col = app.inputState[idx];
        el.setAttribute('aria-label', face + ' sticker ' + ((idx % (app.size * app.size)) + 1) + ': ' + (col ? COLORS[col].name : 'blank') + ', changing color. Tap to stop.');
      } else {
        el.removeAttribute('aria-pressed');
      }
    });
  }
}

function stopAutoCycle() {
  if (app.autoTimer !== null) clearTimeout(app.autoTimer);
  app.autoTimer = null;
  if (app.autoIdx !== null) {
    const idx = app.autoIdx;
    app.autoIdx = null;
    markAutoSticker();
    const cell = document.querySelector('#cubeNet .sticker-cell[data-idx="' + idx + '"]');
    if (cell) paintStickerElement(cell, idx);
    const closeup = document.querySelector('#faceGuide .guide-sticker[data-guide-idx="' + idx + '"]');
    if (closeup) paintStickerElement(closeup, idx);
  }
}

function scheduleAutoCycle() {
  if (app.autoTimer !== null) clearTimeout(app.autoTimer);
  app.autoTimer = null;
  if (app.autoIdx === null) return;
  app.autoTimer = setTimeout(() => {
    app.autoTimer = null;
    if (app.autoIdx === null || app.entryMode !== 'auto' || app.tab !== 'solver') {
      stopAutoCycle();
      return;
    }
    changeSticker(app.autoIdx, false);
    scheduleAutoCycle();
  }, app.speedSeconds * 1000);
}

function enterSticker(idx) {
  const N = app.size;
  if (N === 3 && idx % 9 === 4) return;
  if (app.entryMode === 'auto') {
    if (app.autoIdx === idx) {
      stopAutoCycle();
      sound.click();
      return;
    }
    stopAutoCycle();
    app.guideFace = FACES[Math.floor(idx / (N * N))];
    hideSolutionPlayer();
    clearSolverError();
    app.autoIdx = idx;
    // A blank sticker gets its smart starting color right away.
    if (!app.inputState[idx]) changeSticker(idx, true);
    else sound.click();
    renderFaceGuide();
    markAutoSticker();
    scheduleAutoCycle();
    return;
  }
  stopAutoCycle();
  app.guideFace = FACES[Math.floor(idx / (N * N))];
  changeSticker(idx, true);
}

function changeSticker(idx, tapped) {
  const N = app.size;
  app.inputState[idx] = app.entryMode === 'palette'
    ? app.selectedColor
    : nextStickerColor(N, app.inputState, idx);
  if (tapped) sound.click();
  hideSolutionPlayer();
  clearSolverError();

  // Keep the same DOM nodes so fast repeated taps always hit the same sticker.
  const cell = document.querySelector('#cubeNet .sticker-cell[data-idx="' + idx + '"]');
  if (cell) {
    paintStickerElement(cell, idx);
    popSticker(cell);
  }
  renderPalette();
  renderFaceGuide();
  markAutoSticker();
  solverCube3D.setState(app.inputState);
}

function popSticker(el) {
  if (!el || !el.animate) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (el._pop) el._pop.cancel();
  el._pop = el.animate([
    { transform: 'scale(1)' },
    { transform: 'scale(.84)', offset: .3 },
    { transform: 'scale(1.1)', offset: .7 },
    { transform: 'scale(1)' },
  ], { duration: 180, easing: 'ease-out' });
}

function renderNet() {
  stopAutoCycle();
  const wrap = document.getElementById('cubeNet');
  const N = app.size;
  const faceMeta = FACES.map((face, fi) => ({
    face, fi, cls: 'net-' + face.toLowerCase(),
    label: `${ENTRY_GUIDE[face].name} · ${COLORS[SOLVED_FACE_COLOR[face]].name}`,
  }));

  wrap.innerHTML = faceMeta.map((fm) => {
    let cells = '';
    for (let i = 0; i < N * N; i++) {
      const idx = fm.fi * (N * N) + i;
      const col = app.inputState[idx];
      const hex = col && COLORS[col] ? COLORS[col].hex : '#CBD5E1';
      const locked = N === 3 && i === 4;
      cells += `<button type="button" class="sticker-cell ${locked ? 'locked' : ''}" data-idx="${idx}" data-color="${col || ''}" style="background:${hex}" aria-label="${fm.face} sticker ${i + 1}: ${col ? COLORS[col].name : 'blank'}${locked ? ' (locked center)' : ''}" ${locked ? 'disabled' : ''}></button>`;
    }
    return `
      <div class="net-face ${fm.cls}" data-face="${fm.face}">
        <button type="button" class="net-face-label" data-guide-face="${fm.face}" aria-label="How to enter ${fm.label}">${fm.label}</button>
        <div class="net-grid size-${N}">${cells}</div>
      </div>
    `;
  }).join('');

  wrap.querySelectorAll('.sticker-cell:not(.locked)').forEach((cell) => {
    cell.addEventListener('click', () => enterSticker(Number(cell.dataset.idx)));
  });
  wrap.querySelectorAll('[data-guide-face]').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.guideFace = btn.dataset.guideFace;
      renderFaceGuide();
      const guide = document.getElementById('faceGuide');
      guide.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  });
  renderFaceGuide();
}

function renderFaceGuide() {
  drawFaceGuide();
  if (app.autoIdx !== null) markAutoSticker();
}

function drawFaceGuide() {
  const wrap = document.getElementById('faceGuide');
  if (!wrap) return;
  const existing = wrap.querySelector('.guide-grid');
  if (existing && existing.dataset.face === (app.guideFace || 'F') &&
      existing.classList.contains('size-' + app.size)) {
    const N = app.size, face = app.guideFace || 'F';
    const nb = neighborIndices(N, face);
    const hex = idx => COLORS[app.inputState[idx]] ? COLORS[app.inputState[idx]].hex : '#CBD5E1';
    existing.querySelectorAll('.guide-sticker').forEach(btn => paintStickerElement(btn, Number(btn.dataset.guideIdx)));
    for (const side of ['above','below','left','right']) {
      const strips = wrap.querySelectorAll('.guide-' + side + ' i');
      nb[side].forEach((idx, i) => { if (strips[i]) strips[i].style.background = hex(idx); });
    }
    document.querySelectorAll('#cubeNet .net-face').forEach(el => {
      el.classList.toggle('guide-selected', el.dataset.face === face);
      el.classList.toggle('guide-suspect', el.dataset.face === app.suspectFace);
    });
    return;
  }
  const N = app.size;
  const face = app.guideFace || 'F';
  const g = ENTRY_GUIDE[face];
  const nb = neighborIndices(N, face);
  const base = FACES.indexOf(face) * N * N;
  const order = ['F', 'R', 'B', 'L', 'U', 'D'];
  const hex = idx => COLORS[app.inputState[idx]] ? COLORS[app.inputState[idx]].hex : '#CBD5E1';

  const edge = (side, dir) => {
    const other = g[side];
    return `<div class="guide-edge guide-${side}"><span class="guide-edge-name">${COLORS[SOLVED_FACE_COLOR[other]].name}</span><span class="guide-strip ${dir}">${nb[side].map(i => `<i style="background:${hex(i)}"></i>`).join('')}</span></div>`;
  };
  let cells = '';
  for (let i = 0; i < N * N; i++) {
    const idx = base + i;
    const locked = N === 3 && i === 4;
    const col = app.inputState[idx];
    cells += `<button type="button" class="guide-sticker ${locked ? 'locked' : ''}" data-guide-idx="${idx}" data-color="${col || ''}" style="background:${hex(idx)}" aria-label="Close-up ${face} sticker ${i + 1}: ${col ? COLORS[col].name : 'blank'}" ${locked ? 'disabled' : ''}></button>`;
  }
  const next = order[(order.indexOf(face) + 1) % order.length];

  wrap.innerHTML = `
    <div class="face-guide-tabs" role="group" aria-label="Choose a face for holding instructions">
      ${order.map(f => `<button type="button" class="face-guide-tab ${f === face ? 'active' : ''}" data-face="${f}" aria-pressed="${f === face}">${ENTRY_GUIDE[f].name}</button>`).join('')}
    </div>
    <div class="face-guide-body">
      <div class="guide-picture" aria-label="${faceName(face)} view">
        ${edge('above','horizontal')}
        ${edge('left','vertical')}
        <div class="guide-grid size-${N}" data-face="${face}">${cells}</div>
        ${edge('right','vertical')}
        ${edge('below','horizontal')}
      </div>
      <div class="guide-copy">
        <h3>${faceName(face)}</h3>
        <p id="faceGuideText">${g.how}</p>
        <p class="guide-small">Copy rows from left to right. The thin strips show the neighboring sides touching this face.</p>
        <button type="button" class="btn btn-soft btn-sm" id="btnNextFace">Next face: ${ENTRY_GUIDE[next].name}</button>
      </div>
    </div>`;

  wrap.querySelectorAll('.face-guide-tab').forEach(btn => btn.addEventListener('click', () => {
    app.guideFace = btn.dataset.face;
    renderFaceGuide();
  }));
  wrap.querySelectorAll('.guide-sticker:not(.locked)').forEach(btn => btn.addEventListener('click', () => {
    enterSticker(Number(btn.dataset.guideIdx));
    const closeup = [...document.querySelectorAll('#faceGuide .guide-sticker')].find(el => el.dataset.guideIdx === btn.dataset.guideIdx);
    popSticker(closeup);
  }));
  document.getElementById('btnNextFace').addEventListener('click', () => {
    app.guideFace = next;
    renderFaceGuide();
  });
  document.querySelectorAll('#cubeNet .net-face').forEach(el => {
    el.classList.toggle('guide-selected', el.dataset.face === face);
    el.classList.toggle('guide-suspect', el.dataset.face === app.suspectFace);
  });
}

function showSolverError(msg, suspect = null) {
  app.suspectFace = suspect;
  const el = document.getElementById('solverError');
  el.textContent = msg;
  el.classList.remove('hidden');
  sound.oops();
}

function clearSolverError() {
  app.suspectFace = null;
  document.querySelectorAll('#cubeNet .guide-suspect').forEach(el => el.classList.remove('guide-suspect'));
  const el = document.getElementById('solverError');
  el.textContent = '';
  el.classList.add('hidden');
}

// ============================================================
// SOLVER TAB — SOLVE & STEP-BY-STEP PLAYBACK
// ============================================================
async function runSolve() {
  stopAutoCycle();
  clearSolverError();
  stopSolutionPlayback();

  let v = validateCube(app.size, app.inputState);
  if (!v.valid) {
    v = diagnoseCube(app.size, app.inputState, v);
    showSolverError(v.reason, v.suspectFace || null);
    if (v.suspectFace) {
      app.guideFace = v.suspectFace;
      renderFaceGuide();
    }
    return;
  }

  if (isSolved(app.size, app.inputState)) {
    showSolverError('Good news — your cube is already solved! Try "Random Scramble" to test the solver.');
    return;
  }

  const btn = document.getElementById('btnSolve');
  const btnText = document.getElementById('btnSolveText');
  btn.disabled = true;
  btnText.textContent = 'Solving...';

  try {
    let moves = [];
    let stages = [];

    if (app.size === 2) {
      if (app.solveMethod === 'optimal') {
        moves = solve2x2Optimal(app.inputState);
      } else {
        const st = solve2x2Beginner(app.inputState);
        let cursor = 0;
        for (const s of st) {
          stages.push({ title: s.title, tip: s.tip, startIdx: cursor, endIdx: cursor + s.moves.length });
          moves.push(...s.moves);
          cursor += s.moves.length;
        }
      }
    } else {
      if (app.solveMethod === 'optimal') {
        moves = await solve3x3KociembaAsync(v.facelets);
      } else {
        const st = solve3x3Beginner(app.inputState);
        let cursor = 0;
        for (const s of st) {
          stages.push({ title: s.title, tip: s.tip, startIdx: cursor, endIdx: cursor + s.moves.length });
          moves.push(...s.moves);
          cursor += s.moves.length;
        }
      }
    }

    // Build precomputed state timeline so Back/Next/Jump are instant and exact
    const states = [app.inputState.slice()];
    let cur = app.inputState.slice();
    for (const mv of moves) {
      cur = applySolutionMove(app.size, cur, mv);
      states.push(cur);
    }

    app.solutionMoves = moves;
    app.solutionStages = stages;
    app.solutionStates = states;
    app.solStep = 0;

    solverCube3D.cancelAnimation();
    solverCube3D.setState(states[0]);
    solverCube3D.resetView();

    showSolutionPlayer();
    sound.good();
  } catch (err) {
    showSolverError(err && err.message ? err.message : 'Could not solve this cube.');
  } finally {
    btn.disabled = false;
    btnText.textContent = 'Solve My Cube!';
  }
}

function showSolutionPlayer() {
  const card = document.getElementById('solutionCard');
  card.classList.remove('hidden');

  const methodName = app.solveMethod === 'optimal'
    ? (app.size === 2 ? 'Optimal 2×2 Solve' : 'Fastest Kociemba Solve')
    : 'Beginner Layer-by-Layer';
  document.getElementById('solutionTitle').textContent = methodName;
  document.getElementById('solutionSubtitle').textContent = `${app.solutionMoves.length} move${app.solutionMoves.length === 1 ? '' : 's'} total`;

  renderStagePills();
  renderSolutionMoveCards();
  updateSolutionUI();
}

function hideSolutionPlayer() {
  stopSolutionPlayback();
  document.getElementById('solutionCard').classList.add('hidden');
  updateSolverOrientation(false);
}

function renderStagePills() {
  const wrap = document.getElementById('beginnerStagePills');
  if (!app.solutionStages.length) {
    wrap.classList.add('hidden');
    wrap.innerHTML = '';
    return;
  }
  wrap.classList.remove('hidden');
  wrap.innerHTML = app.solutionStages.map((st, idx) => `
    <button type="button" class="stage-pill" data-stage="${idx}">${st.title}</button>
  `).join('');

  wrap.querySelectorAll('.stage-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopSolutionPlayback();
      const st = app.solutionStages[Number(btn.dataset.stage)];
      jumpToSolutionStep(st.startIdx);
    });
  });
}

function renderSolutionMoveCards() {
  const wrap = document.getElementById('solutionMoveCards');
  wrap.innerHTML = app.solutionMoves.map((mv, idx) => `
    <button type="button" class="move-chip-btn" data-step="${idx + 1}" title="${describeMove(mv)}">${mv}</button>
  `).join('');

  wrap.querySelectorAll('.move-chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopSolutionPlayback();
      jumpToSolutionStep(Number(btn.dataset.step));
    });
  });
}

function jumpToSolutionStep(stepIdx) {
  app.solStep = Math.max(0, Math.min(app.solutionMoves.length, stepIdx));
  solverCube3D.cancelAnimation();
  solverCube3D.setState(app.solutionStates[app.solStep]);
  updateSolutionUI();
}

function updateSolutionUI() {
  const total = app.solutionMoves.length;
  const k = app.solStep;
  const flips = app.solutionMoves.slice(0, k).filter(m => m === FLIP).length;
  updateSolverOrientation(flips % 2 === 1);
  const flipNotice = document.getElementById('solverFlipNotice');
  const nextIsFlip = app.solutionMoves[k] === FLIP;
  const didFlip = k > 0 && app.solutionMoves[k - 1] === FLIP;
  flipNotice.classList.toggle('hidden', !(nextIsFlip || (didFlip && k < total) || didFlip));
  flipNotice.textContent = nextIsFlip
    ? 'Next: Flip it! White goes to the bottom. Keep the same front color facing you.'
    : 'Flip it! White is now on the bottom and Yellow is on top. Keep holding it this way.';
  const hero = document.getElementById('currentMoveNotation');
  const stepLabel = document.getElementById('currentMoveStep');
  const eng = document.getElementById('currentMoveEnglish');

  if (k === 0) {
    hero.textContent = app.solutionMoves[0] || 'Done';
    stepLabel.textContent = `Ready · ${total} moves`;
    eng.textContent = app.solutionMoves[0]
      ? `First move: ${describeMove(app.solutionMoves[0])}`
      : 'Cube is solved!';
  } else if (k >= total) {
    hero.textContent = 'Done!';
    stepLabel.textContent = `Step ${total} of ${total}`;
    eng.textContent = 'Awesome!! Your cube is completely solved!';
  } else {
    const mv = app.solutionMoves[k - 1];
    hero.textContent = mv;
    stepLabel.textContent = `Step ${k} of ${total}`;
    eng.textContent = describeMove(mv);
  }

  document.getElementById('solBack').disabled = k <= 0;
  document.getElementById('solNext').disabled = k >= total;

  // Highlight move chips
  document.querySelectorAll('#solutionMoveCards .move-chip-btn').forEach((btn) => {
    const s = Number(btn.dataset.step);
    btn.classList.toggle('done', s < k);
    btn.classList.toggle('current', s === k);
  });

  // Highlight active stage pill
  if (app.solutionStages.length) {
    const activeIdx = app.solutionStages.findIndex((st) => k >= st.startIdx && k <= st.endIdx);
    document.querySelectorAll('#beginnerStagePills .stage-pill').forEach((btn, idx) => {
      btn.classList.toggle('active', idx === (activeIdx === -1 ? 0 : activeIdx));
    });
  }
}

async function stepSolutionForward() {
  if (app.solStep >= app.solutionMoves.length) return false;
  const mv = app.solutionMoves[app.solStep];
  app.solStep++;
  updateSolutionUI();
  sound.click();
  await solverCube3D.animateMove(mv, app.solutionStates[app.solStep], mv === FLIP ? 650 : 300);
  if (app.solStep === app.solutionMoves.length) {
    sound.celebrate();
  }
  return app.solStep < app.solutionMoves.length;
}

async function stepSolutionBack() {
  if (app.solStep <= 0) return;
  const mv = invertMove(app.solutionMoves[app.solStep - 1]);
  app.solStep--;
  updateSolutionUI();
  sound.click();
  await solverCube3D.animateMove(mv, app.solutionStates[app.solStep], 240);
}

function renderSpeed() {
  const text = app.speedSeconds.toFixed(1);
  for (const [id, title] of [['entry', 'Color speed'], ['play', 'Play speed']]) {
    document.getElementById(id + 'SpeedLabel').textContent = title + ': ' + text + ' s';
    const input = document.getElementById(id + 'Speed');
    input.value = String(4.5 - app.speedSeconds);
    input.setAttribute('aria-valuetext', text + ' seconds');
  }
  document.querySelectorAll('.timing-step').forEach((btn) => {
    const delta = Number(btn.dataset.speedStep);
    btn.disabled = (delta < 0 && app.speedSeconds <= 0.5) || (delta > 0 && app.speedSeconds >= 4);
  });
  // Keep even a half-turn inside the chosen time between moves.
  if (solverCube3D) solverCube3D.setSpeed(app.speedSeconds <= 0.5 ? 2 : app.speedSeconds <= 1 ? 1.5 : 1);
}

function setSpeedSeconds(value) {
  const next = normalizeSpeed(value);
  if (next === app.speedSeconds) {
    renderSpeed();
    return;
  }
  app.speedSeconds = next;
  try { localStorage.setItem(SPEED_KEY, String(next)); } catch {}
  renderSpeed();
  // Restart the countdown for a sticker that is already cycling.
  if (app.autoIdx !== null) scheduleAutoCycle();
  if (app.solPlaying && app.solNextTick) {
    clearTimeout(app.solPlayTimer);
    app.solPlayTimer = setTimeout(app.solNextTick, app.speedSeconds * 1000);
  }
}

function toggleSolutionPlayback() {
  if (app.solPlaying) {
    stopSolutionPlayback();
    return;
  }
  if (app.solStep >= app.solutionMoves.length) {
    jumpToSolutionStep(0);
  }
  app.solPlaying = true;
  const token = ++app.solPlayToken;
  updatePlayBtnUI();

  const tick = async () => {
    if (!app.solPlaying || token !== app.solPlayToken) return;
    app.solPlayTimer = null;
    app.solNextTick = null;
    const started = performance.now();
    const used = app.speedSeconds;
    const more = await stepSolutionForward();
    if (token !== app.solPlayToken) return;
    if (!more || !app.solPlaying) {
      stopSolutionPlayback();
      return;
    }
    // Start each move the chosen number of seconds after the previous one began.
    const wait = used === app.speedSeconds
      ? Math.max(0, app.speedSeconds * 1000 - (performance.now() - started))
      : app.speedSeconds * 1000;
    app.solNextTick = tick;
    app.solPlayTimer = setTimeout(tick, wait);
  };
  tick();
}

function stopSolutionPlayback() {
  app.solPlaying = false;
  app.solPlayToken++;
  app.solNextTick = null;
  if (app.solPlayTimer) {
    clearTimeout(app.solPlayTimer);
    app.solPlayTimer = null;
  }
  updatePlayBtnUI();
}

function updatePlayBtnUI() {
  document.getElementById('solPlayIcon').classList.toggle('hidden', app.solPlaying);
  document.getElementById('solPauseIcon').classList.toggle('hidden', !app.solPlaying);
  document.getElementById('solPlayLabel').textContent = app.solPlaying ? 'Pause' : 'Play';
}

// ============================================================
// LEARN TAB — LESSONS, ANIMATED DEMO & "TRY IT!" PRACTICE
// ============================================================
function renderLearnOrientation(lesson, step) {
  const el = document.getElementById('learnOrientation');
  if (!lesson.yellowTop) {
    el.classList.remove('flip');
    el.innerHTML = '<strong>White on Top · Green in Front</strong><span>' +
      (lesson.stepNum === 1 ? 'This is how you start holding your cube.' : 'Build the white layer here. Later, you will flip the cube.') + '</span>';
  } else if (lesson.demoMoves[0] === FLIP && step === 0) {
    el.classList.add('flip');
    el.innerHTML = '<strong>Flip it! White goes to the bottom</strong><span>Your white layer is done. Turn the whole cube upside down, keeping Green facing you. Yellow will be on top.</span>';
  } else {
    el.classList.add('flip');
    el.innerHTML = '<strong>Flip it! White goes to the bottom</strong><span>Hold Yellow on Top and Green in Front. Left and right swap when you flip: Orange is now on the right.</span>';
  }
}

function currentLesson() {
  const list = getLessonsForSize(app.size);
  return list[Math.min(app.lessonIdx, list.length - 1)];
}

function renderLearnTab() {
  const list = getLessonsForSize(app.size);
  const doneCount = list.filter((l) => app.completedLessons.has(l.id)).length;
  document.getElementById('learnHeading').textContent = `${app.size}×${app.size} Layer-by-Layer Path`;
  document.getElementById('learnBadgeCount').textContent = `${doneCount} / ${list.length} Done`;
  document.getElementById('learnProgressBar').style.width = `${Math.round((doneCount / list.length) * 100)}%`;

  const strip = document.getElementById('lessonStrip');
  strip.innerHTML = list.map((l, i) => {
    const done = app.completedLessons.has(l.id);
    const active = i === app.lessonIdx;
    const checkSvg = done
      ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>'
      : `<span>${l.stepNum}.</span>`;
    return `<button type="button" class="lesson-pill-card ${active ? 'active' : ''} ${done ? 'completed' : ''}" data-lidx="${i}">${checkSvg}<span>${l.title}</span></button>`;
  }).join('');

  strip.querySelectorAll('.lesson-pill-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.lessonIdx = Number(btn.dataset.lidx);
      app.learnMode = 'demo';
      sound.click();
      renderLearnTab();
    });
  });

  const lesson = currentLesson();
  document.getElementById('lessonStepPill').textContent = `Step ${lesson.stepNum} of ${list.length}`;
  const doneBadge = document.getElementById('lessonDoneBadge');
  doneBadge.textContent = `Badge: ${lesson.badge}`;
  doneBadge.classList.toggle('hidden', !app.completedLessons.has(lesson.id));

  document.getElementById('lessonTitle').textContent = lesson.title;
  document.getElementById('lessonExplain').textContent = lesson.explanation;
  document.getElementById('lessonCases').innerHTML = lesson.casesHtml;
  document.getElementById('lessonAlgChips').innerHTML = lesson.algorithm
    .map((m) => `<span class="alg-chip">${m}</span>`).join('');
  document.getElementById('lessonMemory').textContent = lesson.memoryPhrase;

  document.getElementById('btnPrevLesson').disabled = app.lessonIdx <= 0;
  document.getElementById('btnNextLesson').disabled = app.lessonIdx >= list.length - 1;

  setLearnMode(app.learnMode);
}

function setLearnMode(mode) {
  app.learnMode = mode;
  stopDemoPlayback();

  document.getElementById('lmodeDemo').classList.toggle('active', mode === 'demo');
  document.getElementById('lmodePractice').classList.toggle('active', mode === 'practice');
  document.getElementById('learnDemoControls').classList.toggle('hidden', mode !== 'demo');
  document.getElementById('learnPracticeControls').classList.toggle('hidden', mode !== 'practice');

  const lesson = currentLesson();
  const startState = lessonStartState(lesson);
  renderLearnOrientation(lesson, 0);
  learnCube3D.resetView();

  if (mode === 'demo') {
    app.demoStep = 0;
    learnCube3D.cancelAnimation();
    learnCube3D.setSize(lesson.size, startState);
    document.getElementById('learnDemoStatus').textContent = 'Tap Play Demo to watch this algorithm step by step!';
  } else {
    app.tryState = startState;
    app.tryHistory = [];
    app.tryStep = 0;
    learnCube3D.cancelAnimation();
    learnCube3D.setSize(lesson.size, app.tryState);
    setTryFeedback(lesson.practiceHint, '');
    renderTryChips();
    renderLearnKeypad();
  }
}

async function stepDemoForward() {
  const lesson = currentLesson();
  if (app.demoStep >= lesson.demoMoves.length) return false;
  const mv = lesson.demoMoves[app.demoStep];
  app.demoStep++;
  const nextState = lessonStateAfter(lesson, app.demoStep);
  renderLearnOrientation(lesson, app.demoStep);
  document.getElementById('learnDemoStatus').textContent = `Move ${app.demoStep}/${lesson.demoMoves.length}: ${mv} — ${describeMove(mv)}`;
  sound.click();
  await learnCube3D.animateMove(mv, nextState, 340);
  if (app.demoStep === lesson.demoMoves.length) {
    document.getElementById('learnDemoStatus').textContent = 'Goal reached! Tap "Try It!" to practice it yourself.';
    sound.good();
  }
  return app.demoStep < lesson.demoMoves.length;
}

function toggleDemoPlay() {
  if (app.demoPlaying) {
    stopDemoPlayback();
    return;
  }
  const lesson = currentLesson();
  if (app.demoStep >= lesson.demoMoves.length) {
    setLearnMode('demo');
  }
  app.demoPlaying = true;
  document.getElementById('demoPlay').textContent = 'Pause';

  const tick = async () => {
    if (!app.demoPlaying) return;
    const more = await stepDemoForward();
    if (!more || !app.demoPlaying) {
      stopDemoPlayback();
      return;
    }
    app.demoTimer = setTimeout(tick, 480);
  };
  tick();
}

function stopDemoPlayback() {
  app.demoPlaying = false;
  if (app.demoTimer) {
    clearTimeout(app.demoTimer);
    app.demoTimer = null;
  }
  const btn = document.getElementById('demoPlay');
  if (btn) btn.textContent = 'Play Demo';
}

function setTryFeedback(text, mood) {
  const el = document.getElementById('tryFeedback');
  el.textContent = text;
  el.classList.remove('good', 'oops');
  if (mood) el.classList.add(mood);
}

function renderTryChips() {
  const lesson = currentLesson();
  const wrap = document.getElementById('tryProgressChips');
  wrap.innerHTML = lesson.demoMoves.map((mv, idx) => {
    const done = idx < app.tryStep;
    const next = idx === app.tryStep;
    const label = done || app.tryShowHint ? mv : '?';
    return `<span class="try-chip ${done ? 'done' : next ? 'next' : ''}">${label}</span>`;
  }).join('');
}

function renderLearnKeypad() {
  const lesson = currentLesson();
  const wrap = document.getElementById('learnKeypad');
  const nextMove = lesson.demoMoves[app.tryStep] || '';

  // Build buttons for allowed faces (plain, prime, and 2 if needed in algorithm)
  const needsDouble = new Set(lesson.demoMoves.filter((m) => m.endsWith('2')).map((m) => m[0]));
  const buttons = [];
  for (const f of lesson.allowedFaces) {
    buttons.push(f, f + "'");
    if (needsDouble.has(f)) buttons.push(f + '2');
  }
  if (lesson.demoMoves.includes(FLIP)) buttons.push(FLIP);

  wrap.innerHTML = buttons.map((mv) => {
    const glow = app.tryShowHint && mv === nextMove ? 'hint-glow' : '';
    return `<button type="button" class="key-btn ${glow}" data-mv="${mv}">${mv}</button>`;
  }).join('');

  wrap.querySelectorAll('.key-btn').forEach((btn) => {
    btn.addEventListener('click', () => handleTryMove(btn.dataset.mv));
  });
}

async function handleTryMove(mv) {
  const lesson = currentLesson();
  if (app.tryStep >= lesson.demoMoves.length) return;

  const expected = lesson.demoMoves[app.tryStep];
  const nextState = applyMove(lesson.size, app.tryState, mv);
  app.tryHistory.push({ mv, prevState: app.tryState, prevStep: app.tryStep });
  app.tryState = nextState;
  if (mv === FLIP) renderLearnOrientation(lesson, app.tryStep + (mv === expected ? 1 : 0));

  if (mv === expected) {
    app.tryStep++;
    sound.click();
    await learnCube3D.animateMove(mv, app.tryState, 220);

    if (app.tryStep >= lesson.demoMoves.length) {
      app.completedLessons.add(lesson.id);
      saveProgress();
      updateStarsPill();
      sound.celebrate();
      setTryFeedback(`Nailed it!! You earned the "${lesson.badge}" badge!`, 'good');
      renderTryChips();
      renderLearnKeypad();
      // Update progress bar & badge pill without resetting Try It cube
      const list = getLessonsForSize(app.size);
      const doneCount = list.filter((l) => app.completedLessons.has(l.id)).length;
      document.getElementById('learnBadgeCount').textContent = `${doneCount} / ${list.length} Done`;
      document.getElementById('learnProgressBar').style.width = `${Math.round((doneCount / list.length) * 100)}%`;
      document.getElementById('lessonDoneBadge').classList.remove('hidden');
      document.querySelectorAll('#lessonStrip .lesson-pill-card').forEach((el, i) => {
        if (i === app.lessonIdx) el.classList.add('completed');
      });
    } else {
      setTryFeedback(`Nice! ${app.tryStep}/${lesson.demoMoves.length} moves done. Next: ${app.tryShowHint ? lesson.demoMoves[app.tryStep] : 'keep going!'}`, 'good');
      renderTryChips();
      renderLearnKeypad();
    }
  } else {
    sound.oops();
    await learnCube3D.animateMove(mv, app.tryState, 200);
    setTryFeedback(`Almost! That was ${mv} — tap Undo and try ${app.tryShowHint ? expected : 'a different turn'}!`, 'oops');
  }
}

async function handleTryUndo() {
  if (!app.tryHistory.length) return;
  const last = app.tryHistory.pop();
  app.tryState = last.prevState;
  app.tryStep = last.prevStep;
  renderLearnOrientation(currentLesson(), app.tryStep);
  sound.click();
  await learnCube3D.animateMove(invertMove(last.mv), app.tryState, 180);
  setTryFeedback('Undone! Try the highlighted move.', '');
  renderTryChips();
  renderLearnKeypad();
}

// ============================================================
// PRACTICE TAB — SCRAMBLE, VIRTUAL CUBE & SPEED TIMER
// ============================================================
function renderPracticeKeypad() {
  const wrap = document.getElementById('practiceKeypad');
  const faces = app.size === 2 ? ['U', 'R', 'F', 'D', 'L', 'B'] : ['U', 'R', 'F', 'D', 'L', 'B'];
  const moves = [];
  for (const f of faces) moves.push(f, f + "'");
  wrap.innerHTML = moves.map((mv) => `
    <button type="button" class="key-btn" data-mv="${mv}">${mv}</button>
  `).join('');

  wrap.querySelectorAll('.key-btn').forEach((btn) => {
    btn.addEventListener('click', () => handlePracticeMove(btn.dataset.mv));
  });
}

async function handlePracticeMove(mv) {
  app.practiceHistory.push({ mv, prevState: app.practiceState });
  app.practiceState = applyMove(app.size, app.practiceState, mv);
  sound.click();
  await practiceCube3D.animateMove(mv, app.practiceState, 170);

  const solved = isSolved(app.size, app.practiceState);
  if (solved && app.practiceScrambled) {
    app.practiceScrambled = false;
    document.getElementById('practiceSolvedBanner').classList.remove('hidden');
    sound.celebrate();
    if (app.timerRunning) stopTimer(true);
  } else {
    document.getElementById('practiceSolvedBanner').classList.add('hidden');
  }
}

async function handlePracticeUndo() {
  if (!app.practiceHistory.length) return;
  const last = app.practiceHistory.pop();
  app.practiceState = last.prevState;
  sound.click();
  await practiceCube3D.animateMove(invertMove(last.mv), app.practiceState, 160);
}

function newScramble() {
  app.currentScramble = generateScramble(app.size, app.size === 2 ? 11 : 20);
  document.getElementById('scrambleDisplay').textContent = app.currentScramble.join(' ');
}

function applyCurrentScramble() {
  app.practiceState = applyMoves(app.size, createSolved(app.size), app.currentScramble);
  app.practiceHistory = [];
  app.practiceScrambled = true;
  practiceCube3D.cancelAnimation();
  practiceCube3D.setState(app.practiceState);
  document.getElementById('practiceSolvedBanner').classList.add('hidden');
  sound.click();
}

function formatMs(ms) {
  const sec = ms / 1000;
  if (sec < 60) return sec.toFixed(2).padStart(5, '0');
  const m = Math.floor(sec / 60);
  const rem = (sec - m * 60).toFixed(2).padStart(5, '0');
  return `${m}:${rem}`;
}

function toggleTimer() {
  if (app.timerRunning) {
    stopTimer(true);
  } else {
    startTimer();
  }
}

function startTimer() {
  app.timerRunning = true;
  app.timerStart = performance.now();
  const pad = document.getElementById('timerPad');
  pad.classList.add('running');
  document.getElementById('timerHint').textContent = 'Timing... Tap (or press Space) to Stop!';
  sound.click();

  const tick = () => {
    if (!app.timerRunning) return;
    document.getElementById('timerDisplay').textContent = formatMs(performance.now() - app.timerStart);
    app.timerRaf = requestAnimationFrame(tick);
  };
  tick();
}

function stopTimer(record) {
  if (!app.timerRunning) return;
  app.timerRunning = false;
  if (app.timerRaf) cancelAnimationFrame(app.timerRaf);
  const elapsed = Math.round(performance.now() - app.timerStart);
  const pad = document.getElementById('timerPad');
  pad.classList.remove('running');
  document.getElementById('timerHint').textContent = 'Tap here (or press Space) to Start!';

  if (record && elapsed >= 150) {
    document.getElementById('timerDisplay').textContent = formatMs(elapsed);
    app.timesBySize[app.size].unshift(elapsed);
    if (app.timesBySize[app.size].length > 50) app.timesBySize[app.size].pop();
    saveTimes();
    renderTimerStats();
    sound.good();
  }
}

function renderTimerStats() {
  const list = app.timesBySize[app.size] || [];
  document.getElementById('statCount').textContent = String(list.length);
  document.getElementById('statBest').textContent = list.length ? formatMs(Math.min(...list)) : '--';

  if (list.length >= 5) {
    const last5 = list.slice(0, 5).sort((a, b) => a - b);
    const avg = (last5[1] + last5[2] + last5[3]) / 3;
    document.getElementById('statAo5').textContent = formatMs(avg);
  } else {
    document.getElementById('statAo5').textContent = '--';
  }

  const ol = document.getElementById('timesList');
  if (!list.length) {
    ol.innerHTML = '<li style="list-style:none;color:var(--text-muted);font-weight:600;">No solves yet — scramble and start the timer!</li>';
  } else {
    ol.innerHTML = list.slice(0, 12).map((ms) => `<li>${formatMs(ms)}</li>`).join('');
  }
}

// ============================================================
// EVENT WIRING & BOOT
// ============================================================
function bindEvents() {
  // Size toggle
  document.querySelectorAll('.size-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.click();
      switchSize(Number(btn.dataset.size));
    });
  });

  // Sound toggle
  document.getElementById('soundToggle').addEventListener('click', () => {
    sound.toggle();
    updateSoundIcons();
  });

  // Main tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.click();
      switchTab(btn.dataset.tab);
    });
  });

  // Solver buttons
  document.getElementById('solverResetView').addEventListener('click', () => solverCube3D.resetView());
  document.getElementById('btnScrambleInput').addEventListener('click', () => {
    const scr = generateScramble(app.size, app.size === 2 ? 10 : 18);
    app.inputState = applyMoves(app.size, createSolved(app.size), scr);
    hideSolutionPlayer();
    clearSolverError();
    renderPalette();
    renderNet();
    solverCube3D.setState(app.inputState);
    sound.click();
  });
  document.getElementById('btnResetInput').addEventListener('click', () => {
    app.inputState = createSolved(app.size);
    hideSolutionPlayer();
    clearSolverError();
    renderPalette();
    renderNet();
    solverCube3D.setState(app.inputState);
    sound.click();
  });
  document.getElementById('btnClearInput').addEventListener('click', () => {
    const N = app.size;
    app.inputState = new Array(N * N * 6).fill('');
    if (N === 3) {
      FACES.forEach((f, fi) => { app.inputState[fi * 9 + 4] = SOLVED_FACE_COLOR[f]; });
    }
    hideSolutionPlayer();
    clearSolverError();
    renderPalette();
    renderNet();
    solverCube3D.setState(app.inputState);
    sound.click();
  });

  document.querySelectorAll('[data-entry-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopAutoCycle();
      const mode = btn.dataset.entryMode;
      // Tapping the palette button again returns to the default automatic mode.
      app.entryMode = mode === 'palette' && app.entryMode === 'palette' ? 'auto' : mode;
      sound.click();
      updateSolverGuideText();
      renderPalette();
    });
  });

  document.querySelectorAll('.timing-range').forEach((input) => {
    // Moving the slider to the right makes changes faster.
    input.addEventListener('input', () => setSpeedSeconds(4.5 - Number(input.value)));
  });
  document.querySelectorAll('.timing-step').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = Math.min(4, Math.max(0.5, app.speedSeconds + Number(btn.dataset.speedStep)));
      setSpeedSeconds(next);
      sound.click();
    });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopAutoCycle();
      stopSolutionPlayback();
    }
  });
  window.addEventListener('pagehide', () => {
    stopAutoCycle();
    stopSolutionPlayback();
  });

  // Prevent iOS from selecting text, showing a callout, or zooming on rapid sticker taps.
  for (const id of ['cubeNet', 'faceGuide']) {
    const el = document.getElementById(id);
    el.addEventListener('dblclick', (e) => {
      if (e.target.closest('.sticker-cell, .guide-sticker')) e.preventDefault();
    });
    el.addEventListener('contextmenu', (e) => {
      if (e.target.closest('.sticker-cell, .guide-sticker')) e.preventDefault();
    });
  }

  document.querySelectorAll('.method-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.solveMethod = btn.dataset.method;
      document.querySelectorAll('.method-btn').forEach((b) => b.classList.toggle('active', b === btn));
      sound.click();
    });
  });

  document.getElementById('btnSolve').addEventListener('click', runSolve);
  document.getElementById('editStickersBtn').addEventListener('click', () => {
    hideSolutionPlayer();
    solverCube3D.cancelAnimation();
    solverCube3D.setState(app.inputState);
  });
  document.getElementById('solRestart').addEventListener('click', () => {
    stopSolutionPlayback();
    jumpToSolutionStep(0);
    sound.click();
  });
  document.getElementById('solBack').addEventListener('click', () => {
    stopSolutionPlayback();
    stepSolutionBack();
  });
  document.getElementById('solNext').addEventListener('click', () => {
    stopSolutionPlayback();
    stepSolutionForward();
  });
  document.getElementById('solPlay').addEventListener('click', toggleSolutionPlayback);

  // Learn buttons
  document.getElementById('lmodeDemo').addEventListener('click', () => { sound.click(); setLearnMode('demo'); });
  document.getElementById('lmodePractice').addEventListener('click', () => { sound.click(); setLearnMode('practice'); });
  document.getElementById('learnResetView').addEventListener('click', () => learnCube3D.resetView());
  document.getElementById('demoReset').addEventListener('click', () => { sound.click(); setLearnMode('demo'); });
  document.getElementById('demoPlay').addEventListener('click', toggleDemoPlay);
  document.getElementById('demoStep').addEventListener('click', () => { stopDemoPlayback(); stepDemoForward(); });
  document.getElementById('tryUndo').addEventListener('click', handleTryUndo);
  document.getElementById('tryReset').addEventListener('click', () => { sound.click(); setLearnMode('practice'); });
  document.getElementById('tryToggleHint').addEventListener('click', () => {
    app.tryShowHint = !app.tryShowHint;
    document.getElementById('tryToggleHint').textContent = app.tryShowHint ? 'Hide Hint' : 'Show Hint';
    renderTryChips();
    renderLearnKeypad();
  });
  document.getElementById('btnStartTry').addEventListener('click', () => { sound.click(); setLearnMode('practice'); });
  document.getElementById('btnPrevLesson').addEventListener('click', () => {
    if (app.lessonIdx > 0) { app.lessonIdx--; app.learnMode = 'demo'; sound.click(); renderLearnTab(); }
  });
  document.getElementById('btnNextLesson').addEventListener('click', () => {
    const list = getLessonsForSize(app.size);
    if (app.lessonIdx < list.length - 1) { app.lessonIdx++; app.learnMode = 'demo'; sound.click(); renderLearnTab(); }
  });

  // Practice buttons
  document.getElementById('pracUndo').addEventListener('click', handlePracticeUndo);
  document.getElementById('pracResetCube').addEventListener('click', () => {
    app.practiceState = createSolved(app.size);
    app.practiceHistory = [];
    app.practiceScrambled = false;
    practiceCube3D.cancelAnimation();
    practiceCube3D.setState(app.practiceState);
    document.getElementById('practiceSolvedBanner').classList.add('hidden');
    sound.click();
  });
  document.getElementById('pracResetView').addEventListener('click', () => practiceCube3D.resetView());
  document.getElementById('btnNewScramble').addEventListener('click', () => { sound.click(); newScramble(); });
  document.getElementById('btnApplyScramble').addEventListener('click', applyCurrentScramble);
  document.getElementById('timerPad').addEventListener('click', toggleTimer);
  document.getElementById('btnClearTimes').addEventListener('click', () => {
    app.timesBySize[app.size] = [];
    saveTimes();
    renderTimerStats();
    sound.click();
  });

  // Spacebar shortcut for Practice timer
  window.addEventListener('keydown', (e) => {
    if (app.tab === 'practice' && e.code === 'Space' && !e.repeat) {
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
        e.preventDefault();
        toggleTimer();
      }
    }
  });
}

function registerSW() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function boot() {
  updateStarsPill();
  updateSoundIcons();
  updateSolverGuideText();
  renderPalette();
  renderNet();
  ensure3DInstances();
  renderLearnTab();
  renderPracticeKeypad();
  newScramble();
  renderTimerStats();
  bindEvents();
  renderSpeed();
  initKociembaWorker();
  registerSW();
}

boot();
