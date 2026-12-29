// Cube Coach — Interactive 3D Rubik's Cube (Three.js, vendored locally)
import * as THREE from '../vendor/three.module.js';
import { COLORS, FACES } from './cube-model.js';

const STICKER_HEX = {
  Y: 0xFACC15,
  W: 0xFFFFFF,
  G: 0x16A34A,
  B: 0x2563EB,
  O: 0xF97316,
  R: 0xDC2626,
  '': 0x94A3B8,
};

const BODY_COLOR = 0x1A202C;

// Material cache
const bodyMat = new THREE.MeshStandardMaterial({
  color: BODY_COLOR,
  roughness: 0.42,
  metalness: 0.08,
});

function makeStickerMat(hex) {
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness: 0.28,
    metalness: 0.04,
  });
}

const stickerMats = {};
for (const [k, hex] of Object.entries(STICKER_HEX)) {
  stickerMats[k] = makeStickerMat(hex);
}

// Create a rounded-rectangle shape for crisp cubie stickers
function createRoundedSquareGeo(size, radius) {
  const s = size / 2;
  const r = Math.min(radius, s * 0.4);
  const shape = new THREE.Shape();
  shape.moveTo(-s + r, -s);
  shape.lineTo(s - r, -s);
  shape.quadraticCurveTo(s, -s, s, -s + r);
  shape.lineTo(s, s - r);
  shape.quadraticCurveTo(s, s, s - r, s);
  shape.lineTo(-s + r, s);
  shape.quadraticCurveTo(-s, s, -s, s - r);
  shape.lineTo(-s, -s + r);
  shape.quadraticCurveTo(-s, -s, -s + r, -s);
  return new THREE.ShapeGeometry(shape, 4);
}

export class Cube3D {
  constructor(container, options = {}) {
    this.container = container;
    this.size = options.size || 3;
    this.state = options.state || null;
    this.onSwipeMove = options.onSwipeMove || null;
    this.animating = false;
    this.animQueue = [];
    this.speedMultiplier = 1;
    this.destroyed = false;

    // Orbit angles (yaw, pitch)
    this.defaultYaw = -0.58;
    this.defaultPitch = 0.46;
    this.yaw = this.defaultYaw;
    this.pitch = this.defaultPitch;
    this.targetYaw = this.defaultYaw;
    this.targetPitch = this.defaultPitch;

    this._initScene();
    this._buildCube(this.size);
    if (this.state) this.setState(this.state);
    this._bindPointer();
    this._bindResize();
    this._loop();
  }

  _initScene() {
    const w = this.container.clientWidth || 300;
    const h = this.container.clientHeight || 300;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 100);
    this.camera.position.set(0, 0, 7.6);
    this.camera.lookAt(0, 0, 0);

    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'default' });
    } catch (e) {
      this.fallback = true;
      this.container.innerHTML = '<div class="webgl-fallback">3D preview unavailable on this browser. Use the 2D net and move cards!</div>';
      return;
    }

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';

    // Studio lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xdbeafe, 1.15);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 0.95);
    key.position.set(5, 8, 7);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xe0f2fe, 0.45);
    fill.position.set(-6, -4, 4);
    this.scene.add(fill);

    this.rootGroup = new THREE.Group();
    this.scene.add(this.rootGroup);
    this.cubeGroup = new THREE.Group();
    this.rootGroup.add(this.cubeGroup);
    this.pivot = new THREE.Group();
    this.cubeGroup.add(this.pivot);

    this.raycaster = new THREE.Raycaster();
  }

  _buildCube(size) {
    if (this.fallback) return;
    this.size = size;
    // Clear existing cubies
    while (this.cubeGroup.children.length > 0) {
      const ch = this.cubeGroup.children[0];
      if (ch === this.pivot) {
        while (this.pivot.children.length > 0) this.pivot.remove(this.pivot.children[0]);
        this.cubeGroup.remove(ch);
      } else {
        this.cubeGroup.remove(ch);
      }
    }
    this.pivot = new THREE.Group();
    this.cubeGroup.add(this.pivot);

    this.cubies = [];
    this.stickerMeshes = []; // indexed by sticker index (0..53 or 0..23)

    const N = size;
    const totalSpan = N === 2 ? 2.55 : 2.95;
    const step = totalSpan / N;
    const cubieSize = step * 0.94;
    const stickerSize = cubieSize * 0.84;
    const offset = (N - 1) / 2;

    const boxGeo = new THREE.BoxGeometry(cubieSize, cubieSize, cubieSize);
    const stickerGeo = createRoundedSquareGeo(stickerSize, stickerSize * 0.14);
    const half = cubieSize / 2 + 0.008;

    for (let gx = 0; gx < N; gx++) {
      for (let gy = 0; gy < N; gy++) {
        for (let gz = 0; gz < N; gz++) {
          // Skip hollow center of 3x3
          if (N === 3 && gx === 1 && gy === 1 && gz === 1) continue;
          const cubie = new THREE.Group();
          cubie.position.set((gx - offset) * step, (gy - offset) * step, (gz - offset) * step);
          cubie.userData = { gx, gy, gz };

          const body = new THREE.Mesh(boxGeo, bodyMat);
          cubie.add(body);

          const addSticker = (faceIdx, row, col, pos, rot, faceLetter) => {
            const idx = faceIdx * (N * N) + row * N + col;
            const m = new THREE.Mesh(stickerGeo, stickerMats['']);
            m.position.set(pos[0], pos[1], pos[2]);
            m.rotation.set(rot[0], rot[1], rot[2]);
            m.userData = { stickerIdx: idx, face: faceLetter, gx, gy, gz };
            cubie.add(m);
            this.stickerMeshes[idx] = m;
          };

          // U (+Y) faceIdx=0: row = gz, col = gx
          if (gy === N - 1) {
            addSticker(0, gz, gx, [0, half, 0], [-Math.PI / 2, 0, 0], 'U');
          }
          // R (+X) faceIdx=1: row = N-1-gy, col = N-1-gz
          if (gx === N - 1) {
            addSticker(1, N - 1 - gy, N - 1 - gz, [half, 0, 0], [0, Math.PI / 2, 0], 'R');
          }
          // F (+Z) faceIdx=2: row = N-1-gy, col = gx
          if (gz === N - 1) {
            addSticker(2, N - 1 - gy, gx, [0, 0, half], [0, 0, 0], 'F');
          }
          // D (-Y) faceIdx=3: row = N-1-gz, col = gx
          if (gy === 0) {
            addSticker(3, N - 1 - gz, gx, [0, -half, 0], [Math.PI / 2, 0, 0], 'D');
          }
          // L (-X) faceIdx=4: row = N-1-gy, col = gz
          if (gx === 0) {
            addSticker(4, N - 1 - gy, gz, [-half, 0, 0], [0, -Math.PI / 2, 0], 'L');
          }
          // B (-Z) faceIdx=5: row = N-1-gy, col = N-1-gx
          if (gz === 0) {
            addSticker(5, N - 1 - gy, N - 1 - gx, [0, 0, -half], [0, Math.PI, 0], 'B');
          }

          this.cubeGroup.add(cubie);
          this.cubies.push(cubie);
        }
      }
    }
  }

  setSize(size, state) {
    if (this.size !== size) {
      this.cancelAnimation();
      this._buildCube(size);
    }
    if (state) this.setState(state);
  }

  setState(state) {
    this.state = state ? state.slice() : null;
    if (state) this.container.dataset.state = state.map(c => c || '-').join('');
    this.container.dataset.animating = (this.animating || this.animQueue.length) ? '1' : '0';
    if (this.fallback || !state) return;
    for (let i = 0; i < state.length; i++) {
      const m = this.stickerMeshes[i];
      if (!m) continue;
      const c = state[i] || '';
      m.material = stickerMats[c] || stickerMats[''];
    }
  }

  setSpeed(mult) {
    this.speedMultiplier = mult || 1;
  }

  resetView() {
    this.targetYaw = this.defaultYaw;
    this.targetPitch = this.defaultPitch;
  }

  cancelAnimation() {
    this.animQueue = [];
    if (this.animating && this._finishCurrentAnim) {
      this._finishCurrentAnim(true);
    }
  }

  // Animate a single move, then snap stickers to nextState
  animateMove(move, nextState, durationMs = 280) {
    if (this.fallback) {
      this.setState(nextState);
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.animQueue.push({ move, nextState, durationMs, resolve });
      if (!this.animating) this._runNextAnim();
    });
  }

  _runNextAnim() {
    if (this.animQueue.length === 0) {
      this.animating = false;
      this.container.dataset.animating = '0';
      return;
    }
    this.animating = true;
    this.container.dataset.animating = '1';
    const item = this.animQueue.shift();
    const { move, nextState, durationMs, resolve } = item;
    const face = move[0];
    const mod = move.slice(1);
    const N = this.size;

    const axisMap = {
      U: { axis: 'y', sign: -1, filter: c => c.userData.gy === N - 1 },
      D: { axis: 'y', sign:  1, filter: c => c.userData.gy === 0 },
      R: { axis: 'x', sign: -1, filter: c => c.userData.gx === N - 1 },
      L: { axis: 'x', sign:  1, filter: c => c.userData.gx === 0 },
      F: { axis: 'z', sign: -1, filter: c => c.userData.gz === N - 1 },
      B: { axis: 'z', sign:  1, filter: c => c.userData.gz === 0 },
    };
    const spec = move === 'Flip'
      ? { axis: 'z', sign: 1, filter: () => true }
      : axisMap[face];
    if (!spec) {
      this.setState(nextState);
      resolve();
      this._runNextAnim();
      return;
    }

    const mult = move === 'Flip' ? 2 : mod === '2' ? 2 : mod === "'" ? -1 : 1;
    const targetAngle = spec.sign * mult * (Math.PI / 2);

    // Respect prefers-reduced-motion
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dur = reduced ? 1 : Math.max(80, (durationMs * (mod === '2' ? 1.35 : 1)) / this.speedMultiplier);

    const moving = this.cubies.filter(spec.filter);
    this.pivot.rotation.set(0, 0, 0);
    for (const c of moving) this.pivot.add(c);

    const startTime = performance.now();

    const finish = (cancelled = false) => {
      this._finishCurrentAnim = null;
      this.pivot.rotation.set(0, 0, 0);
      for (const c of moving) this.cubeGroup.add(c);
      if (nextState) this.setState(nextState);
      resolve();
      if (!cancelled) this._runNextAnim();
      else { this.animating = false; this.container.dataset.animating = '0'; }
    };

    this._finishCurrentAnim = finish;

    const step = (now) => {
      if (this.destroyed || this._finishCurrentAnim !== finish) return;
      const t = Math.min(1, (now - startTime) / dur);
      // Cubic ease-out
      const ease = 1 - Math.pow(1 - t, 3);
      this.pivot.rotation[spec.axis] = targetAngle * ease;
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        finish(false);
      }
    };
    requestAnimationFrame(step);
  }

  _bindPointer() {
    if (this.fallback) return;
    const el = this.renderer.domElement;
    let dragging = false;
    let startX = 0, startY = 0;
    let lastX = 0, lastY = 0;
    let hitInfo = null;
    let swipeFired = false;

    const getNDC = (clientX, clientY) => {
      const rect = el.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * 2 - 1,
        y: -((clientY - rect.top) / rect.height) * 2 + 1,
      };
    };

    el.addEventListener('pointerdown', (e) => {
      dragging = true;
      swipeFired = false;
      startX = lastX = e.clientX;
      startY = lastY = e.clientY;
      hitInfo = null;

      // Optional swipe-to-turn detection when onSwipeMove is enabled
      if (this.onSwipeMove && !this.animating) {
        const ndc = getNDC(e.clientX, e.clientY);
        this.raycaster.setFromCamera(ndc, this.camera);
        const meshes = this.stickerMeshes.filter(Boolean);
        const hits = this.raycaster.intersectObjects(meshes, false);
        if (hits.length > 0) {
          hitInfo = hits[0].object.userData;
        }
      }
      el.setPointerCapture?.(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      // If user swipes firmly on a sticker and swipe-to-turn is enabled (Shift or direct sticker swipe on Practice/TryIt)
      if (hitInfo && this.onSwipeMove && !swipeFired) {
        const totalDx = e.clientX - startX;
        const totalDy = e.clientY - startY;
        if (Math.hypot(totalDx, totalDy) > 36) {
          const mv = this._inferSwipeMove(hitInfo, totalDx, totalDy);
          if (mv) {
            swipeFired = true;
            dragging = false;
            this.onSwipeMove(mv);
            return;
          }
        }
      }

      this.targetYaw += dx * 0.011;
      this.targetPitch = Math.max(-1.25, Math.min(1.25, this.targetPitch + dy * 0.011));
    });

    const end = () => { dragging = false; hitInfo = null; };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  // Simple intuitive swipe-to-turn on Front/Top/Right faces when viewing default angle
  _inferSwipeMove(hit, dx, dy) {
    const N = this.size;
    const horiz = Math.abs(dx) > Math.abs(dy);
    if (hit.face === 'F') {
      if (horiz) {
        if (hit.gy === N - 1) return dx < 0 ? 'U' : "U'";
        if (hit.gy === 0) return dx > 0 ? 'D' : "D'";
      } else {
        if (hit.gx === N - 1) return dy < 0 ? 'R' : "R'";
        if (hit.gx === 0) return dy > 0 ? 'L' : "L'";
      }
    } else if (hit.face === 'U') {
      if (horiz) {
        if (hit.gz === N - 1) return dx > 0 ? 'F' : "F'";
        if (hit.gz === 0) return dx < 0 ? 'B' : "B'";
      } else {
        if (hit.gx === N - 1) return dy < 0 ? 'R' : "R'";
        if (hit.gx === 0) return dy > 0 ? 'L' : "L'";
      }
    } else if (hit.face === 'R') {
      if (horiz) {
        if (hit.gy === N - 1) return dx < 0 ? 'U' : "U'";
        if (hit.gy === 0) return dx > 0 ? 'D' : "D'";
      } else {
        if (hit.gz === N - 1) return dy > 0 ? 'F' : "F'";
        if (hit.gz === 0) return dy < 0 ? 'B' : "B'";
      }
    }
    return null;
  }

  _bindResize() {
    if (this.fallback) return;
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(this.container);
  }

  resize() {
    if (this.fallback || this.destroyed) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _loop() {
    if (this.destroyed || this.fallback) return;
    this.yaw += (this.targetYaw - this.yaw) * 0.16;
    this.pitch += (this.targetPitch - this.pitch) * 0.16;
    this.rootGroup.rotation.y = this.yaw;
    this.rootGroup.rotation.x = this.pitch;
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(() => this._loop());
  }

  destroy() {
    this.destroyed = true;
    if (this._ro) this._ro.disconnect();
    if (this.renderer) this.renderer.dispose();
  }
}
