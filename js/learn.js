// ===== Learn Module Script =====

const LEARN_PROGRESS_KEY = "rubiks-learn-progress";
const stepCards = Array.from(document.querySelectorAll(".step-card"));
const progressTextEl = document.getElementById("learn-progress-text");
const progressFillEl = document.getElementById("learn-progress-fill");
const resetProgressBtn = document.getElementById("reset-progress-btn");

function loadCompletedSteps() {
  try {
    const raw = localStorage.getItem(LEARN_PROGRESS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

const completedSteps = loadCompletedSteps();

function saveCompletedSteps() {
  localStorage.setItem(LEARN_PROGRESS_KEY, JSON.stringify(Array.from(completedSteps)));
}

function updateProgressUI() {
  const total = stepCards.length;
  const doneCount = stepCards.filter((card) => completedSteps.has(card.dataset.step)).length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  if (progressTextEl) {
    progressTextEl.textContent = `${doneCount} / ${total} steps completed`;
  }
  if (progressFillEl) {
    progressFillEl.style.width = `${pct}%`;
  }

  stepCards.forEach((card) => {
    const isDone = completedSteps.has(card.dataset.step);
    card.classList.toggle("completed", isDone);
    const btn = card.querySelector(".complete-btn");
    if (btn) {
      btn.textContent = isDone ? "✓ Completed" : "Mark Complete";
    }
  });
}

// Toggle algorithm visibility
document.querySelectorAll(".reveal-btn").forEach((btn) => {
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const card = btn.closest(".step-card");
    const algo = card ? card.querySelector(".algorithm") : null;
    if (!algo) return;

    const isOpen = algo.classList.toggle("open");
    btn.textContent = isOpen ? "Hide Algorithm" : "Show Algorithm";
    btn.setAttribute("aria-expanded", String(isOpen));
  });
});

// Copy algorithm to clipboard
document.querySelectorAll(".copy-btn").forEach((btn) => {
  btn.addEventListener("click", async (e) => {
    e.stopPropagation();
    const algoCode = btn.previousElementSibling;
    const text = algoCode ? algoCode.textContent.trim() : "";
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = "✓ Copied";
      setTimeout(() => {
        btn.textContent = "Copy";
      }, 1500);
    } catch {
      btn.textContent = "Copy failed";
      setTimeout(() => {
        btn.textContent = "Copy";
      }, 1500);
    }
  });
});

// Toggle step completion
document.querySelectorAll(".complete-btn").forEach((btn) => {
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    const card = btn.closest(".step-card");
    const stepId = card ? card.dataset.step : null;
    if (!stepId) return;

    if (completedSteps.has(stepId)) {
      completedSteps.delete(stepId);
    } else {
      completedSteps.add(stepId);
    }
    saveCompletedSteps();
    updateProgressUI();
  });
});

// Reset progress
if (resetProgressBtn) {
  resetProgressBtn.addEventListener("click", () => {
    completedSteps.clear();
    saveCompletedSteps();
    updateProgressUI();
  });
}

// Highlight active step when clicked
stepCards.forEach((card) => {
  card.addEventListener("click", () => {
    stepCards.forEach((s) => s.classList.remove("active-step"));
    card.classList.add("active-step");
  });
});

// Lightbox zoom for step diagrams
const lightboxEl = document.getElementById("image-lightbox");
const lightboxImg = document.getElementById("lightbox-img");
const lightboxCaption = document.getElementById("lightbox-caption");
const lightboxClose = document.getElementById("lightbox-close");

function closeLightbox() {
  if (lightboxEl) {
    lightboxEl.classList.remove("open");
  }
}

document.querySelectorAll(".step-image").forEach((img) => {
  img.title = "Click to zoom";
  img.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!lightboxEl || !lightboxImg || !lightboxCaption) return;
    const card = img.closest(".step-card");
    const title = card ? card.querySelector("h3")?.textContent : img.alt;
    lightboxImg.src = img.src;
    lightboxImg.alt = img.alt;
    lightboxCaption.textContent = title || "";
    lightboxEl.classList.add("open");
  });
});

if (lightboxClose) {
  lightboxClose.addEventListener("click", closeLightbox);
}

if (lightboxEl) {
  lightboxEl.addEventListener("click", (e) => {
    if (e.target === lightboxEl) closeLightbox();
  });
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeLightbox();
});

updateProgressUI();
