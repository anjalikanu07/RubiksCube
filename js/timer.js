// ===== Timer Module Script =====

const TIMER_STORAGE_KEY = "rubiks-timer-solves";

// DOM elements
const scrambleDisplay = document.getElementById("scramble-display");
const newScrambleBtn = document.getElementById("new-scramble-btn");
const timeDisplay = document.getElementById("time-display");
const timerStatusEl = document.getElementById("timer-status");
const startStopBtn = document.getElementById("start-stop-btn");
const resetBtn = document.getElementById("reset-btn");
const bestTimeEl = document.getElementById("best-time");
const avgTimeEl = document.getElementById("avg-time");
const avg12TimeEl = document.getElementById("avg12-time");
const solveCountEl = document.getElementById("solve-count");
const solveListEl = document.getElementById("solve-list");
const clearHistoryBtn = document.getElementById("clear-history-btn");

// Timer variables
let startTime = 0;
let elapsed = 0;
let timerRaf = null;
let running = false;
let spaceReady = false;
let ignoreNextSpaceUp = false;

function loadTimes() {
  try {
    const raw = localStorage.getItem(TIMER_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((n) => typeof n === "number" && n > 0) : [];
  } catch {
    return [];
  }
}

let times = loadTimes();

function saveTimes() {
  localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(times));
}

// ===== Scramble Generator =====
const moves = ["R", "R'", "R2", "L", "L'", "L2", "U", "U'", "U2", "D", "D'", "D2", "F", "F'", "F2", "B", "B'", "B2"];

function generateScramble(length = 20) {
  const scramble = [];
  let prevMove = "";
  for (let i = 0; i < length; i++) {
    let move;
    do {
      move = moves[Math.floor(Math.random() * moves.length)];
    } while (move[0] === prevMove[0]);
    scramble.push(move);
    prevMove = move;
  }
  return scramble.join(" ");
}

function newScramble() {
  scrambleDisplay.textContent = generateScramble();
}

// ===== Formatting =====
function formatTime(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const centiseconds = Math.floor((ms % 1000) / 10);

  return (
    `${String(minutes).padStart(2, "0")}:` +
    `${String(seconds).padStart(2, "0")}.` +
    `${String(centiseconds).padStart(2, "0")}`
  );
}

function updateDisplay(ms) {
  timeDisplay.textContent = formatTime(ms);
}

function setStatus(text, stateClass = "") {
  if (timerStatusEl) timerStatusEl.textContent = text;
  timeDisplay.classList.remove("is-ready", "is-running");
  if (stateClass) timeDisplay.classList.add(stateClass);
}

// ===== Timer Functions =====
function tickTimer() {
  if (!running) return;
  elapsed = performance.now() - startTime;
  updateDisplay(elapsed);
  timerRaf = requestAnimationFrame(tickTimer);
}

function startTimer() {
  elapsed = 0;
  startTime = performance.now();
  running = true;
  startStopBtn.textContent = "Stop";
  setStatus("Solving... press Space or Stop", "is-running");
  timerRaf = requestAnimationFrame(tickTimer);
}

function stopTimer() {
  if (!running) return;
  if (timerRaf) {
    cancelAnimationFrame(timerRaf);
    timerRaf = null;
  }
  elapsed = performance.now() - startTime;
  updateDisplay(elapsed);
  running = false;
  startStopBtn.textContent = "Start";
  setStatus("Hold Spacebar or click Start");

  if (elapsed > 50) {
    times.push(Math.round(elapsed));
    saveTimes();
    renderSession();
    newScramble();
  }
}

function resetTimer() {
  if (timerRaf) {
    cancelAnimationFrame(timerRaf);
    timerRaf = null;
  }
  running = false;
  spaceReady = false;
  elapsed = 0;
  updateDisplay(0);
  startStopBtn.textContent = "Start";
  setStatus("Hold Spacebar or click Start");
}

// ===== Stats & History =====
function calcAverage(list, count) {
  if (list.length < count) return null;
  const slice = list.slice(-count);
  const sum = slice.reduce((a, b) => a + b, 0);
  return sum / count;
}

function renderSession() {
  if (solveCountEl) {
    solveCountEl.textContent = String(times.length);
  }

  if (times.length === 0) {
    bestTimeEl.textContent = "--";
    avgTimeEl.textContent = "--";
    if (avg12TimeEl) avg12TimeEl.textContent = "--";
    if (solveListEl) {
      solveListEl.innerHTML = '<li class="solve-empty">No solves recorded yet.</li>';
    }
    return;
  }

  bestTimeEl.textContent = formatTime(Math.min(...times));
  const ao5 = calcAverage(times, 5);
  avgTimeEl.textContent = ao5 !== null ? formatTime(ao5) : "--";

  if (avg12TimeEl) {
    const ao12 = calcAverage(times, 12);
    avg12TimeEl.textContent = ao12 !== null ? formatTime(ao12) : "--";
  }

  if (solveListEl) {
    solveListEl.innerHTML = times
      .map((t, idx) => ({ t, idx }))
      .reverse()
      .map(
        ({ t, idx }) => `
        <li class="solve-item">
          <div>
            <span class="solve-index">#${idx + 1}</span>
            <span class="solve-time-val">${formatTime(t)}</span>
          </div>
          <button class="solve-delete-btn" type="button" data-index="${idx}" aria-label="Delete solve ${idx + 1}">×</button>
        </li>`
      )
      .join("");
  }
}

// ===== Event Listeners =====
startStopBtn.addEventListener("click", () => {
  if (!running) {
    startTimer();
  } else {
    stopTimer();
  }
});

resetBtn.addEventListener("click", resetTimer);

if (newScrambleBtn) {
  newScrambleBtn.addEventListener("click", () => {
    if (!running) newScramble();
  });
}

if (solveListEl) {
  solveListEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".solve-delete-btn");
    if (!btn) return;
    const idx = Number(btn.dataset.index);
    if (!Number.isNaN(idx)) {
      times.splice(idx, 1);
      saveTimes();
      renderSession();
    }
  });
}

if (clearHistoryBtn) {
  clearHistoryBtn.addEventListener("click", () => {
    if (running || times.length === 0) return;
    times = [];
    saveTimes();
    renderSession();
  });
}

// Hold-Spacebar ready + release-to-start (WCA style)
document.addEventListener("keydown", (e) => {
  if (e.code !== "Space") return;
  e.preventDefault();

  if (running) {
    stopTimer();
    ignoreNextSpaceUp = true;
    return;
  }

  if (!e.repeat && !spaceReady) {
    spaceReady = true;
    updateDisplay(0);
    setStatus("Ready — release Spacebar to start", "is-ready");
  }
});

document.addEventListener("keyup", (e) => {
  if (e.code !== "Space") return;
  e.preventDefault();

  if (ignoreNextSpaceUp) {
    ignoreNextSpaceUp = false;
    return;
  }

  if (spaceReady && !running) {
    spaceReady = false;
    startTimer();
  }
});

// ===== Initialize =====
newScramble();
updateDisplay(0);
renderSession();
