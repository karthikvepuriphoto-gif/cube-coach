// Web Worker for vendored cubejs Kociemba two-phase 3x3 solver
importScripts('./cube.js', './solve.js');

let ready = false;
let initError = null;

function ensureInit() {
  if (ready) return;
  try {
    Cube.initSolver();
    ready = true;
    self.postMessage({ type: 'ready' });
  } catch (err) {
    initError = err && err.message ? err.message : String(err);
    self.postMessage({ type: 'error', error: initError });
  }
}

self.onmessage = function (e) {
  const msg = e.data || {};
  if (msg.type === 'init') {
    ensureInit();
    return;
  }
  if (msg.type === 'solve') {
    try {
      ensureInit();
      if (initError) throw new Error(initError);
      const c = Cube.fromString(msg.facelets);
      if (c.isSolved()) {
        self.postMessage({ type: 'result', id: msg.id, moves: [] });
        return;
      }
      const sol = c.solve();
      const moves = sol ? sol.trim().split(/\s+/).filter(Boolean) : [];
      self.postMessage({ type: 'result', id: msg.id, moves });
    } catch (err) {
      self.postMessage({
        type: 'result',
        id: msg.id,
        error: err && err.message ? err.message : String(err),
      });
    }
  }
};
