// ===== Play Module Script =====

const container = document.getElementById("cube-container");
const moveCountEl = document.getElementById("move-count");
const solveTimerEl = document.getElementById("solve-timer");
const solvedBannerEl = document.getElementById("solved-banner");
const solvedSummaryEl = document.getElementById("solved-summary");
const scrambleBtn = document.getElementById("scramble-btn");
const undoBtn = document.getElementById("undo-btn");
const redoBtn = document.getElementById("redo-btn");
const moveHistoryEl = document.getElementById("move-history");
const soundToggleBtn = document.getElementById("sound-toggle");
let isScrambling = false;

// ===== Subtle Web Audio Turn Click =====
const SOUND_STORAGE_KEY = "rubiks-sound-v2";
let soundEnabled = localStorage.getItem(SOUND_STORAGE_KEY) !== "off";
let audioCtx = null;

function updateSoundButton() {
  if (!soundToggleBtn) return;
  soundToggleBtn.textContent = soundEnabled ? "🔊 Sound: On" : "🔇 Sound: Off";
  soundToggleBtn.setAttribute(
    "aria-label",
    soundEnabled ? "Mute turn sound" : "Enable turn sound"
  );
}

function getAudioContext() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

let clickNoiseBuffer = null;

function getClickNoiseBuffer(ctx) {
  if (clickNoiseBuffer && clickNoiseBuffer.sampleRate === ctx.sampleRate) {
    return clickNoiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.05);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.28));
  }
  clickNoiseBuffer = buffer;
  return buffer;
}

function triggerClickTone(ctx) {
  const now = ctx.currentTime;

  // Crisp ABS-plastic friction/snap burst
  const noise = ctx.createBufferSource();
  noise.buffer = getClickNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1900, now);
  filter.Q.setValueAtTime(1.6, now);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.55, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(now);

  // Subtle hollow plastic body click
  const bodyOsc = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  bodyOsc.type = "sine";
  bodyOsc.frequency.setValueAtTime(190, now);
  bodyOsc.frequency.exponentialRampToValueAtTime(85, now + 0.025);

  bodyGain.gain.setValueAtTime(0.16, now);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

  bodyOsc.connect(bodyGain);
  bodyGain.connect(ctx.destination);
  bodyOsc.start(now);
  bodyOsc.stop(now + 0.03);
}

function playTurnClick() {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === "suspended") {
    ctx.resume().then(() => triggerClickTone(ctx)).catch(() => {});
    return;
  }
  triggerClickTone(ctx);
}

function playSolvedChime() {
  if (!soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const notes = [523.25, 659.25];
  notes.forEach((freq, idx) => {
    const start = ctx.currentTime + idx * 0.09;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.06, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.19);
  });
}

if (soundToggleBtn) {
  updateSoundButton();
  soundToggleBtn.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    localStorage.setItem(SOUND_STORAGE_KEY, soundEnabled ? "on" : "off");
    updateSoundButton();
    if (soundEnabled) playTurnClick();
  });
}

// Scene, Camera, Renderer
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  42,
  container.clientWidth / container.clientHeight,
  0.1,
  1000
);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setClearColor(0x000000, 0);
renderer.domElement.style.touchAction = "none";
renderer.domElement.style.cursor = "grab";
container.appendChild(renderer.domElement);

// Uniform lighting (no directional shadows)
scene.add(new THREE.AmbientLight(0xffffff, 1));

// Free 360-degree cube rotation state (no polar-angle lock)
const ORBIT_SENSITIVITY = 0.0075;
const ORBIT_DAMPING = 0.88;
const orbitVelocity = new THREE.Vector2(0, 0);
const cameraUpAxis = new THREE.Vector3();
const cameraRightAxis = new THREE.Vector3();
const deltaQuatX = new THREE.Quaternion();
const deltaQuatY = new THREE.Quaternion();

function applyCubeOrbit(dx, dy) {
  cameraUpAxis.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
  cameraRightAxis.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();

  // Dragging right (+dx) spins cube right around cameraUp;
  // Dragging up (-dy) tilts bottom (Yellow) upward around cameraRight.
  deltaQuatY.setFromAxisAngle(cameraUpAxis, dx * ORBIT_SENSITIVITY);
  deltaQuatX.setFromAxisAngle(cameraRightAxis, dy * ORBIT_SENSITIVITY);

  cubeGroup.quaternion.premultiply(deltaQuatY).premultiply(deltaQuatX).normalize();
}

// Cube variables
const cubies = [];
const cubeGroup = new THREE.Group();
scene.add(cubeGroup);

// Balanced Speedcube Sticker Colors (rich contrast for light & dark themes)
const colors = {
  U: "#f1f5f9", // Up = Clean Off-White
  D: "#eab308", // Down = Rich Golden Yellow
  F: "#16a34a", // Front = Balanced Emerald Green
  B: "#1d4ed8", // Back = Rich Royal Blue
  R: "#dc2626", // Right = Rich Crimson Red
  L: "#ea580c"  // Left = Rich Tangerine Orange
};

// Uniform unlit cube materials (no dark directional shadows)
const stickerMaterialCache = new Map();
const innerPlasticMaterial = new THREE.MeshBasicMaterial({
  color: 0x0b0c10
});

function createStickerMaterial(hexColor) {
  if (stickerMaterialCache.has(hexColor)) {
    return stickerMaterialCache.get(hexColor);
  }

  const size = 256;
  const pad = 15;
  const radius = 30;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  // Thin black cubie frame
  ctx.fillStyle = "#0b0c10";
  ctx.fillRect(0, 0, size, size);

  // Crisp rounded sticker tile with uniform color
  const w = size - pad * 2;
  const h = size - pad * 2;
  ctx.beginPath();
  ctx.moveTo(pad + radius, pad);
  ctx.lineTo(pad + w - radius, pad);
  ctx.quadraticCurveTo(pad + w, pad, pad + w, pad + radius);
  ctx.lineTo(pad + w, pad + h - radius);
  ctx.quadraticCurveTo(pad + w, pad + h, pad + w - radius, pad + h);
  ctx.lineTo(pad + radius, pad + h);
  ctx.quadraticCurveTo(pad, pad + h, pad, pad + h - radius);
  ctx.lineTo(pad, pad + radius);
  ctx.quadraticCurveTo(pad, pad, pad + radius, pad);
  ctx.closePath();

  ctx.fillStyle = hexColor;
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const mat = new THREE.MeshBasicMaterial({ map: texture });

  stickerMaterialCache.set(hexColor, mat);
  return mat;
}

// Rounded-edge cubie geometry (shared across all 27 cubies)
function createRoundedCubieGeometry(size, radius) {
  const segs = 8;
  const geometry = new THREE.BoxGeometry(size, size, size, segs, segs, segs);
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  const half = size * 0.5;
  const innerHalf = half - radius;
  const innerRatio = innerHalf / half;

  function remapAxis(val) {
    const abs = Math.abs(val);
    const u = abs / half;
    const r = u <= 0.25
      ? (u / 0.25) * innerRatio
      : innerRatio + ((u - 0.25) / 0.75) * (1 - innerRatio);
    return Math.sign(val) * r * half;
  }

  function remapUV(val) {
    const centered = (val - 0.5) * 2;
    const u = Math.abs(centered);
    const r = u <= 0.25
      ? (u / 0.25) * innerRatio
      : innerRatio + ((u - 0.25) / 0.75) * (1 - innerRatio);
    return 0.5 + Math.sign(centered) * 0.5 * r;
  }

  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, remapUV(uv.getX(i)), remapUV(uv.getY(i)));
  }

  const v = new THREE.Vector3();
  const clamped = new THREE.Vector3();
  const delta = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.set(
      remapAxis(pos.getX(i)),
      remapAxis(pos.getY(i)),
      remapAxis(pos.getZ(i))
    );

    clamped.set(
      Math.max(-innerHalf, Math.min(innerHalf, v.x)),
      Math.max(-innerHalf, Math.min(innerHalf, v.y)),
      Math.max(-innerHalf, Math.min(innerHalf, v.z))
    );

    delta.subVectors(v, clamped);
    if (delta.lengthSq() > 1e-8) {
      delta.normalize().multiplyScalar(radius);
      v.copy(clamped).add(delta);
    }

    pos.setXYZ(i, v.x, v.y, v.z);
  }

  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

const sharedCubieGeometry = createRoundedCubieGeometry(1.0, 0.055);

// Create cubie
function createCubie(x, y, z) {
  const materials = [
    x === 1 ? createStickerMaterial(colors.R) : innerPlasticMaterial, // right
    x === -1 ? createStickerMaterial(colors.L) : innerPlasticMaterial, // left
    y === 1 ? createStickerMaterial(colors.U) : innerPlasticMaterial, // up
    y === -1 ? createStickerMaterial(colors.D) : innerPlasticMaterial, // down
    z === 1 ? createStickerMaterial(colors.F) : innerPlasticMaterial, // front
    z === -1 ? createStickerMaterial(colors.B) : innerPlasticMaterial  // back
  ];

  const cubelet = new THREE.Mesh(sharedCubieGeometry, materials);
  cubelet.position.set(x, y, z);
  return cubelet;
}

// Build cube
function buildCube() {
  // Solid black core prevents seeing the background through curved seams
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(1.44, 32, 24),
    innerPlasticMaterial
  );
  cubeGroup.add(core);

  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        const cubie = createCubie(x, y, z);
        cubeGroup.add(cubie);
        cubies.push(cubie);
      }
    }
  }
}

// ===== Move Queue, History, Solve Timer + Solved Detection =====
const TURN_DURATION_MS = 200;
const SCRAMBLE_DURATION_MS = 85;
const HALF_PI = Math.PI / 2;
const EPSILON = 1e-8;
const moveQueue = [];
const moveHistory = [];
const redoHistory = [];
let moveCount = 0;
let isTurning = false;

// Solve timer state: "idle" | "ready" | "running" | "solved"
let solveState = "idle";
let solveStartMs = 0;
let solveElapsedMs = 0;
let solveTimerRaf = null;

function formatSolveTime(ms) {
  const totalTenths = Math.floor(ms / 100);
  const tenths = totalTenths % 10;
  const totalSeconds = Math.floor(totalTenths / 10);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${tenths}`;
}

function updateTimerDisplay(ms) {
  if (solveTimerEl) {
    solveTimerEl.textContent = formatSolveTime(ms);
  }
}

function tickSolveTimer() {
  if (solveState !== "running") return;
  solveElapsedMs = performance.now() - solveStartMs;
  updateTimerDisplay(solveElapsedMs);
  solveTimerRaf = requestAnimationFrame(tickSolveTimer);
}

function updateScrambleButton() {
  if (scrambleBtn) {
    scrambleBtn.disabled = isScrambling || solveState === "running";
  }
}

function startSolveTimer() {
  if (solveState === "running") return;
  solveState = "running";
  solveStartMs = performance.now();
  solveElapsedMs = 0;
  updateTimerDisplay(0);
  updateScrambleButton();
  if (solveTimerRaf) cancelAnimationFrame(solveTimerRaf);
  solveTimerRaf = requestAnimationFrame(tickSolveTimer);
}

function stopSolveTimer() {
  if (solveTimerRaf) {
    cancelAnimationFrame(solveTimerRaf);
    solveTimerRaf = null;
  }
  if (solveState === "running") {
    solveElapsedMs = performance.now() - solveStartMs;
    updateTimerDisplay(solveElapsedMs);
  }
}

function resetSolveTimer(nextState = "idle") {
  stopSolveTimer();
  solveState = nextState;
  solveElapsedMs = 0;
  updateTimerDisplay(0);
  hideSolvedBanner();
  updateScrambleButton();
}

function showSolvedBanner() {
  if (!solvedBannerEl || !solvedSummaryEl) return;
  const timeText = formatSolveTime(solveElapsedMs);
  const moveLabel = moveCount === 1 ? "move" : "moves";
  solvedSummaryEl.textContent = `${timeText} in ${moveCount} ${moveLabel}`;
  solvedBannerEl.classList.add("visible");
}

function hideSolvedBanner() {
  if (solvedBannerEl) {
    solvedBannerEl.classList.remove("visible");
  }
}

function getMoveNotation(axis, layerValue, angle) {
  const quarterSteps = Math.round(angle / HALF_PI);
  const normSteps = ((quarterSteps % 4) + 4) % 4;
  if (normSteps === 0) return "";

  let base = "";
  let cwNegativeAngle = true;

  if (axis === "x") {
    if (layerValue === 1) { base = "R"; cwNegativeAngle = true; }
    else if (layerValue === -1) { base = "L"; cwNegativeAngle = false; }
    else { base = "M"; cwNegativeAngle = false; }
  } else if (axis === "y") {
    if (layerValue === 1) { base = "U"; cwNegativeAngle = true; }
    else if (layerValue === -1) { base = "D"; cwNegativeAngle = false; }
    else { base = "E"; cwNegativeAngle = false; }
  } else {
    if (layerValue === 1) { base = "F"; cwNegativeAngle = true; }
    else if (layerValue === -1) { base = "B"; cwNegativeAngle = false; }
    else { base = "S"; cwNegativeAngle = true; }
  }

  if (normSteps === 2) return `${base}2`;
  const isClockwise = cwNegativeAngle ? normSteps === 3 : normSteps === 1;
  return isClockwise ? base : `${base}'`;
}

function updateMoveUI() {
  if (moveCountEl) {
    moveCountEl.textContent = String(moveCount);
  }
  if (undoBtn) {
    undoBtn.disabled = moveHistory.length === 0;
  }
  if (redoBtn) {
    redoBtn.disabled = redoHistory.length === 0;
  }
  if (moveHistoryEl) {
    if (moveHistory.length === 0) {
      moveHistoryEl.innerHTML = '<span class="move-history-empty">Drag a sticker or press U D L R F B</span>';
    } else {
      moveHistoryEl.innerHTML = moveHistory
        .map((m) => `<span class="move-pill">${m.notation}</span>`)
        .join("");
      moveHistoryEl.scrollTop = moveHistoryEl.scrollHeight;
    }
  }
}

const OUTER_FACES = [
  { axis: "x", layerValue: 1, dir: new THREE.Vector3(1, 0, 0) },
  { axis: "x", layerValue: -1, dir: new THREE.Vector3(-1, 0, 0) },
  { axis: "y", layerValue: 1, dir: new THREE.Vector3(0, 1, 0) },
  { axis: "y", layerValue: -1, dir: new THREE.Vector3(0, -1, 0) },
  { axis: "z", layerValue: 1, dir: new THREE.Vector3(0, 0, 1) },
  { axis: "z", layerValue: -1, dir: new THREE.Vector3(0, 0, -1) }
];

function getLocalFaceIndex(cubie, worldFaceDir) {
  const invQuat = cubie.quaternion.clone().invert();
  const localDir = worldFaceDir.clone().applyQuaternion(invQuat);
  const absX = Math.abs(localDir.x);
  const absY = Math.abs(localDir.y);
  const absZ = Math.abs(localDir.z);

  if (absX >= absY && absX >= absZ) return localDir.x > 0 ? 0 : 1;
  if (absY >= absX && absY >= absZ) return localDir.y > 0 ? 2 : 3;
  return localDir.z > 0 ? 4 : 5;
}

function isCubeSolved() {
  if (cubies.length !== 27) return false;
  for (const face of OUTER_FACES) {
    const faceCubies = cubies.filter((c) => Math.round(c.position[face.axis]) === face.layerValue);
    if (faceCubies.length !== 9) return false;

    const firstMat = faceCubies[0].material[getLocalFaceIndex(faceCubies[0], face.dir)];
    if (!firstMat || firstMat === innerPlasticMaterial) return false;

    for (let i = 1; i < faceCubies.length; i++) {
      const mat = faceCubies[i].material[getLocalFaceIndex(faceCubies[i], face.dir)];
      if (mat !== firstMat) return false;
    }
  }
  return true;
}

function checkSolvedState() {
  if (solveState === "running" && isCubeSolved()) {
    stopSolveTimer();
    solveState = "solved";
    updateScrambleButton();
    playSolvedChime();
    showSolvedBanner();
  }
}

function recordUserMove(axis, layerValue, angle) {
  const notation = getMoveNotation(axis, layerValue, angle);
  if (!notation) return;

  if (solveState === "ready") {
    startSolveTimer();
  } else if (solveState === "solved") {
    hideSolvedBanner();
    solveState = "idle";
  }

  moveCount += 1;
  moveHistory.push({ axis, layerValue, angle, notation });
  redoHistory.length = 0;
  updateMoveUI();
  checkSolvedState();
}

function snapToGrid(value) {
  return Math.max(-1, Math.min(1, Math.round(value)));
}

function snapRightAngle(angle) {
  const snapped = Math.round(angle / HALF_PI) * HALF_PI;
  return Math.abs(snapped) < EPSILON ? 0 : snapped;
}

function snapCubieTransform(cubie) {
  cubie.position.set(
    snapToGrid(cubie.position.x),
    snapToGrid(cubie.position.y),
    snapToGrid(cubie.position.z)
  );

  const euler = new THREE.Euler().setFromQuaternion(cubie.quaternion, "XYZ");
  euler.x = snapRightAngle(euler.x);
  euler.y = snapRightAngle(euler.y);
  euler.z = snapRightAngle(euler.z);
  cubie.setRotationFromEuler(euler);
  cubie.updateMatrixWorld(true);
}

// ===== Interactive Mouse / Touch Layer Dragging (onlinecube.com style) =====
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const DRAG_LOCK_PX = 6;
const PX_PER_QUARTER_TURN = 140;
const SNAP_DURATION_MS = 120;
let dragState = null;

function getPointerPosition(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

function getPointerHit(event) {
  getPointerPosition(event);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(cubies, false)[0];
  if (!hit) return null;

  return {
    object: hit.object,
    point: hit.point.clone(),
    normal: hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize()
  };
}

function snapToCardinalNormal(normal) {
  const absX = Math.abs(normal.x);
  const absY = Math.abs(normal.y);
  const absZ = Math.abs(normal.z);

  if (absX >= absY && absX >= absZ) {
    return new THREE.Vector3(Math.sign(normal.x) || 1, 0, 0);
  }
  if (absY >= absX && absY >= absZ) {
    return new THREE.Vector3(0, Math.sign(normal.y) || 1, 0);
  }
  return new THREE.Vector3(0, 0, Math.sign(normal.z) || 1);
}

function getAxisVector(axis) {
  if (axis === "x") return new THREE.Vector3(1, 0, 0);
  if (axis === "y") return new THREE.Vector3(0, 1, 0);
  return new THREE.Vector3(0, 0, 1);
}

function projectDirectionToScreen(origin, worldDir) {
  const rect = renderer.domElement.getBoundingClientRect();
  const p0 = origin.clone().project(camera);
  const p1 = origin.clone().add(worldDir).project(camera);
  return new THREE.Vector2(
    (p1.x - p0.x) * (rect.width * 0.5),
    -(p1.y - p0.y) * (rect.height * 0.5)
  );
}

function getCandidateAxes(normal, hitPoint) {
  const axes = Math.abs(normal.x) > 0.5
    ? ["y", "z"]
    : Math.abs(normal.y) > 0.5
      ? ["x", "z"]
      : ["x", "y"];

  return axes
    .map((axis) => {
      const localMoveDir = new THREE.Vector3().crossVectors(getAxisVector(axis), normal);
      const worldMoveDir = localMoveDir.applyQuaternion(cubeGroup.quaternion);
      const screenDir = projectDirectionToScreen(hitPoint, worldMoveDir);
      if (screenDir.lengthSq() < 1e-6) return null;
      return {
        axis,
        screenUnit: screenDir.normalize()
      };
    })
    .filter(Boolean);
}

function snapDraggedLayer(state) {
  const absAngle = Math.abs(state.currentAngle);
  const quarterTurns = Math.floor((absAngle + HALF_PI * (2 / 3)) / HALF_PI);
  const targetAngle = Math.sign(state.currentAngle) * quarterTurns * HALF_PI;
  const startAngle = state.currentAngle;
  const startTime = performance.now();

  isTurning = true;

  function animateSnap(now) {
    const t = Math.min((now - startTime) / SNAP_DURATION_MS, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    state.tempGroup.rotation[state.lockedAxis] = startAngle + (targetAngle - startAngle) * eased;

    if (t < 1) {
      requestAnimationFrame(animateSnap);
      return;
    }

    state.tempGroup.rotation[state.lockedAxis] = targetAngle;
    state.tempGroup.updateMatrixWorld(true);
    cubeGroup.updateMatrixWorld(true);

    state.faceCubies.forEach((c) => {
      cubeGroup.attach(c);
      snapCubieTransform(c);
    });

    cubeGroup.remove(state.tempGroup);
    cubeGroup.updateMatrixWorld(true);

    if (quarterTurns % 4 !== 0) {
      playTurnClick();
      recordUserMove(state.lockedAxis, state.layerValue, targetAngle);
    }

    isTurning = false;
    processMoveQueue();
  }

  requestAnimationFrame(animateSnap);
}

renderer.domElement.addEventListener("pointerdown", (event) => {
  if (soundEnabled) getAudioContext();
  if (event.button === 2) {
    orbitVelocity.set(0, 0);
    dragState = {
      mode: "orbit",
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY
    };
    renderer.domElement.setPointerCapture(event.pointerId);
    renderer.domElement.style.cursor = "grabbing";
    return;
  }
  if (event.button !== 0) return;
  if (isTurning || dragState) return;

  const hit = getPointerHit(event);
  if (!hit) {
    orbitVelocity.set(0, 0);
    dragState = {
      mode: "orbit",
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY
    };
    renderer.domElement.setPointerCapture(event.pointerId);
    renderer.domElement.style.cursor = "grabbing";
    return;
  }

  const invCubeQuat = cubeGroup.quaternion.clone().invert();
  const localNormal = hit.normal.clone().applyQuaternion(invCubeQuat);
  const normal = snapToCardinalNormal(localNormal);
  const candidates = getCandidateAxes(normal, hit.point);
  if (candidates.length === 0) return;

  dragState = {
    mode: "slice",
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    hitCubie: hit.object,
    candidates,
    lockedAxis: null,
    screenUnit: null,
    layerValue: 0,
    faceCubies: [],
    tempGroup: null,
    currentAngle: 0
  };
  renderer.domElement.setPointerCapture(event.pointerId);
  renderer.domElement.style.cursor = "grabbing";
});

renderer.domElement.addEventListener("pointermove", (event) => {
  if (!dragState) {
    if (event.buttons === 0 && !isTurning) {
      renderer.domElement.style.cursor = getPointerHit(event) ? "pointer" : "grab";
    }
    return;
  }
  if (event.pointerId !== dragState.pointerId) return;

  if (dragState.mode === "orbit") {
    const stepX = event.clientX - dragState.lastX;
    const stepY = event.clientY - dragState.lastY;
    dragState.lastX = event.clientX;
    dragState.lastY = event.clientY;

    applyCubeOrbit(stepX, stepY);
    orbitVelocity.set(stepX, stepY);
    return;
  }

  const dx = event.clientX - dragState.startX;
  const dy = event.clientY - dragState.startY;

  if (!dragState.lockedAxis) {
    if (Math.hypot(dx, dy) < DRAG_LOCK_PX) return;

    let best = null;
    let bestDot = -1;
    for (const candidate of dragState.candidates) {
      const dot = Math.abs(dx * candidate.screenUnit.x + dy * candidate.screenUnit.y);
      if (dot > bestDot) {
        bestDot = dot;
        best = candidate;
      }
    }
    if (!best) return;

    dragState.lockedAxis = best.axis;
    dragState.screenUnit = best.screenUnit;

    const layerValue = Math.round(dragState.hitCubie.position[best.axis]);
    dragState.layerValue = layerValue;
    dragState.faceCubies = cubies.filter((c) => Math.round(c.position[best.axis]) === layerValue);
    dragState.tempGroup = new THREE.Group();
    cubeGroup.add(dragState.tempGroup);

    cubeGroup.updateMatrixWorld(true);
    dragState.tempGroup.updateMatrixWorld(true);
    dragState.faceCubies.forEach((c) => dragState.tempGroup.attach(c));
  }

  const projectedPx = dx * dragState.screenUnit.x + dy * dragState.screenUnit.y;
  dragState.currentAngle = projectedPx * (HALF_PI / PX_PER_QUARTER_TURN);
  dragState.tempGroup.rotation[dragState.lockedAxis] = dragState.currentAngle;
});

function finishDrag(event) {
  renderer.domElement.style.cursor = "grab";

  if (!dragState || event.pointerId !== dragState.pointerId) return;
  const state = dragState;
  dragState = null;

  if (renderer.domElement.hasPointerCapture(event.pointerId)) {
    renderer.domElement.releasePointerCapture(event.pointerId);
  }

  if (state.mode === "slice" && state.tempGroup) {
    snapDraggedLayer(state);
  }
}

renderer.domElement.addEventListener("pointerup", finishDrag);
renderer.domElement.addEventListener("pointercancel", finishDrag);

renderer.domElement.addEventListener("contextmenu", (event) => {
  event.preventDefault();
});

function getMoveSpec(move) {
  switch (move) {
    case "R": return { axis: "x", layerValue: 1, angle: -HALF_PI };
    case "r": return { axis: "x", layerValue: 1, angle: HALF_PI };
    case "L": return { axis: "x", layerValue: -1, angle: HALF_PI };
    case "l": return { axis: "x", layerValue: -1, angle: -HALF_PI };
    case "U": return { axis: "y", layerValue: 1, angle: -HALF_PI };
    case "u": return { axis: "y", layerValue: 1, angle: HALF_PI };
    case "D": return { axis: "y", layerValue: -1, angle: HALF_PI };
    case "d": return { axis: "y", layerValue: -1, angle: -HALF_PI };
    case "F": return { axis: "z", layerValue: 1, angle: -HALF_PI };
    case "f": return { axis: "z", layerValue: 1, angle: HALF_PI };
    case "B": return { axis: "z", layerValue: -1, angle: HALF_PI };
    case "b": return { axis: "z", layerValue: -1, angle: -HALF_PI };
    default: return null;
  }
}

function enqueueMove(moveSpec, options = {}) {
  if (!moveSpec) return;
  moveQueue.push({
    ...moveSpec,
    durationMs: options.durationMs ?? TURN_DURATION_MS,
    recordHistory: options.recordHistory ?? true,
    playSound: options.playSound ?? true,
    onComplete: options.onComplete ?? null
  });
  processMoveQueue();
}

async function processMoveQueue() {
  if (isTurning || dragState) return;
  isTurning = true;

  while (moveQueue.length > 0) {
    const moveSpec = moveQueue.shift();
    await animateFaceTurn(moveSpec.axis, moveSpec.layerValue, moveSpec.angle, moveSpec.durationMs);

    if (moveSpec.playSound) {
      playTurnClick();
    }

    if (moveSpec.recordHistory) {
      recordUserMove(moveSpec.axis, moveSpec.layerValue, moveSpec.angle);
    }

    if (moveSpec.onComplete) {
      moveSpec.onComplete();
    }
  }

  isTurning = false;
}

function animateFaceTurn(axis, layerValue, angle, durationMs = TURN_DURATION_MS) {
  return new Promise((resolve) => {
    const faceCubies = cubies.filter((c) => Math.round(c.position[axis]) === layerValue);
    if (faceCubies.length === 0) {
      resolve();
      return;
    }

    const tempGroup = new THREE.Group();
    cubeGroup.add(tempGroup);

    cubeGroup.updateMatrixWorld(true);
    tempGroup.updateMatrixWorld(true);
    faceCubies.forEach((c) => tempGroup.attach(c));

    const start = performance.now();

    function animateRotation(now) {
      const elapsed = now - start;
      const t = Math.min(elapsed / durationMs, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      tempGroup.rotation[axis] = angle * eased;

      if (t < 1) {
        requestAnimationFrame(animateRotation);
        return;
      }

      tempGroup.rotation[axis] = angle;
      tempGroup.updateMatrixWorld(true);
      cubeGroup.updateMatrixWorld(true);

      faceCubies.forEach((c) => {
        cubeGroup.attach(c);
        snapCubieTransform(c);
      });

      cubeGroup.remove(tempGroup);
      cubeGroup.updateMatrixWorld(true);
      resolve();
    }

    requestAnimationFrame(animateRotation);
  });
}

function triggerScramble() {
  if (isTurning || dragState || isScrambling || solveState === "running") return;
  isScrambling = true;
  resetSolveTimer("idle");
  moveHistory.length = 0;
  redoHistory.length = 0;
  moveCount = 0;
  updateMoveUI();
  updateScrambleButton();

  const moves = ["R", "r", "L", "l", "U", "u", "D", "d", "F", "f", "B", "b"];
  let lastFace = "";

  for (let i = 0; i < 20; i++) {
    let move;
    do {
      move = moves[Math.floor(Math.random() * moves.length)];
    } while (move.toUpperCase() === lastFace);
    lastFace = move.toUpperCase();

    const isLast = i === 19;
    enqueueMove(getMoveSpec(move), {
      durationMs: SCRAMBLE_DURATION_MS,
      recordHistory: false,
      playSound: false,
      onComplete: isLast
        ? () => {
            isScrambling = false;
            moveHistory.length = 0;
            redoHistory.length = 0;
            moveCount = 0;
            solveState = "ready";
            updateMoveUI();
            updateScrambleButton();
          }
        : null
    });
  }
}

function performUndo() {
  if (isTurning || dragState || moveHistory.length === 0) return;
  const lastMove = moveHistory.pop();
  redoHistory.push(lastMove);
  moveCount = Math.max(0, moveCount - 1);
  updateMoveUI();
  enqueueMove(
    {
      axis: lastMove.axis,
      layerValue: lastMove.layerValue,
      angle: -lastMove.angle
    },
    {
      recordHistory: false,
      onComplete: checkSolvedState
    }
  );
}

function performRedo() {
  if (isTurning || dragState || redoHistory.length === 0) return;
  const nextMove = redoHistory.pop();
  moveHistory.push(nextMove);
  moveCount += 1;
  updateMoveUI();
  enqueueMove(
    {
      axis: nextMove.axis,
      layerValue: nextMove.layerValue,
      angle: nextMove.angle
    },
    {
      recordHistory: false,
      onComplete: checkSolvedState
    }
  );
}

function parseAlgorithmToken(token) {
  const match = token.match(/^([RLUDFBrludfb])(['’2]?)$/);
  if (!match) return null;

  const face = match[1].toUpperCase();
  const suffix = match[2];
  const baseSpec = getMoveSpec(face);
  if (!baseSpec) return null;

  if (suffix === "2") {
    return { axis: baseSpec.axis, layerValue: baseSpec.layerValue, angle: baseSpec.angle * 2 };
  }
  if (suffix === "'" || suffix === "’") {
    return { axis: baseSpec.axis, layerValue: baseSpec.layerValue, angle: -baseSpec.angle };
  }
  return baseSpec;
}

function runAlgorithmSequence(text) {
  if (isTurning || dragState) return;
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  for (const token of tokens) {
    const spec = parseAlgorithmToken(token);
    if (spec) {
      enqueueMove(spec, { durationMs: 160 });
    }
  }
}

// ===== Keyboard Controls =====
document.addEventListener("keydown", (e) => {
  const tag = document.activeElement ? document.activeElement.tagName : "";
  if (tag === "INPUT" || tag === "TEXTAREA") return;
  if (soundEnabled) getAudioContext();

  if (e.code === "Space") {
    e.preventDefault();
    triggerScramble();
    return;
  }
  if (e.key === "Backspace") {
    e.preventDefault();
    performUndo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"))) {
    e.preventDefault();
    performRedo();
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  enqueueMove(getMoveSpec(e.key));
});

// ===== Buttons & Algorithm Form =====
const algForm = document.getElementById("alg-form");
const algInput = document.getElementById("alg-input");
if (algForm && algInput) {
  algForm.addEventListener("submit", (e) => {
    e.preventDefault();
    runAlgorithmSequence(algInput.value);
    algInput.blur();
  });
}
document.getElementById("scramble-btn").addEventListener("click", triggerScramble);
document.getElementById("solved-scramble-btn").addEventListener("click", triggerScramble);
undoBtn.addEventListener("click", performUndo);
redoBtn.addEventListener("click", performRedo);

document.getElementById("reset-view-btn").addEventListener("click", () => {
  orbitVelocity.set(0, 0);
  cubeGroup.quaternion.identity();
});

document.getElementById("reset-btn").addEventListener("click", () => {
  if (isTurning || dragState) return;
  moveQueue.length = 0;
  moveHistory.length = 0;
  redoHistory.length = 0;
  moveCount = 0;
  resetSolveTimer("idle");
  updateMoveUI();

  while (cubeGroup.children.length) {
    cubeGroup.remove(cubeGroup.children[0]);
  }
  cubies.length = 0;
  buildCube();
});

// ===== Init =====
buildCube();
updateMoveUI();
camera.position.set(5.4, 4.6, -5.4);
camera.lookAt(0, 0, 0);

function resizeRenderer() {
  if (!container.clientWidth || !container.clientHeight) return;
  camera.aspect = container.clientWidth / container.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(container.clientWidth, container.clientHeight);
}

window.addEventListener("resize", resizeRenderer);
if (typeof ResizeObserver !== "undefined") {
  new ResizeObserver(resizeRenderer).observe(container);
}

function animate() {
  requestAnimationFrame(animate);
  if ((!dragState || dragState.mode !== "orbit") && orbitVelocity.lengthSq() > 0.001) {
    applyCubeOrbit(orbitVelocity.x, orbitVelocity.y);
    orbitVelocity.multiplyScalar(ORBIT_DAMPING);
  }
  renderer.render(scene, camera);
}
animate();
