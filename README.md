# Rubik’s Cube Hub 🧩

A modern, responsive, offline-ready 3D Rubik’s Cube web application featuring an interactive 3D simulator, a WCA-style speedcubing timer, and a 7-step beginner solving guide.

## 🔗 Repository & Demo
👉 **GitHub:** https://github.com/anjalikanu07/RubiksCube  
👉 **Live Link:** https://rubikscube7.netlify.app/

## 🛠️ Tech Stack
- **HTML5**
- **CSS3** (Custom Properties, Grid, Flexbox, Light & Dark Themes)
- **JavaScript (ES6+)**
- **Three.js** (bundled locally in `libs/three.min.js` for offline support)
- **Web Audio API** (synthesized mechanical turn & solve sound effects)
- **LocalStorage API** (persists theme, sound preference, timer solves, and learning progress)

## ✨ Features
- **Interactive 3D Cube (`play.html`):**
  - Click and drag any sticker to turn layers smoothly with live hover & active-slice highlights
  - Free 360° cube rotation by dragging the background (or right-dragging)
  - Auto solve timer & automatic solved-state detection (Scramble locks mid-solve)
  - Undo, Redo, Move Notation History, Algorithm Runner (`R U R' U'`), and keyboard shortcuts (`Space`, `Backspace`, `U D L R F B`)
  - Synthesized plastic turn/snap sound effects with mute toggle
- **Speedcubing Timer (`timer.html`):**
  - WCA-style Spacebar hold-to-ready and release-to-start controls
  - 20-move random scramble generator
  - Tracks **Best Time**, **Average of 5 (Ao5)**, and **Average of 12 (Ao12)**
  - Persistent session solve history with individual delete and clear options
- **7-Step Beginner Guide (`learn.html`):**
  - Sticky sidebar with step quick-jump navigation and saved completion progress
  - Click-to-zoom diagram lightbox and quick move notation reference
  - One-click algorithm copy (including both Right and Left Middle Layer algorithms)
- **Responsive & Themeable:**
  - Works seamlessly across mobile, tablet, and desktop
  - Persistent Light / Dark mode toggle in the navigation bar

## 📂 Project Structure
```text
Rubik'sCubeGame Sem5/
├── assets/
│   └── images/
│       ├── favicon.png
│       ├── logo.png
│       └── onlinecube/        # Step-by-step tutorial diagrams
├── css/
│   └── style.css              # Shared theme, layout, and responsive styles
├── js/
│   ├── main.js                # Global Light/Dark theme toggle & active nav
│   ├── play.js                # 3D cube engine, mouse drag, timer & Web Audio
│   ├── timer.js               # Stopwatch, scramble generator & Ao5/Ao12 stats
│   └── learn.js               # Progress tracking, algorithm toggle, copy & lightbox
├── libs/
│   └── three.min.js           # Local Three.js build for offline play
├── index.html                 # Home landing page
├── play.html                  # 3D Cube Simulator page
├── timer.html                 # Speedcubing Timer page
├── learn.html                 # 7-Step Beginner Tutorial page
└── README.md
```

## 🚀 Running Locally & Deployment
Since all dependencies and assets are bundled locally, no build step is required:

1. **Run locally:** Open the folder in VS Code and launch `index.html` with **Live Server** (or any static HTTP server).
2. **Deploy on GitHub Pages:**
   - Push your latest changes (`git add -A && git commit -m "Add README" && git push`)
   - Go to **Repository Settings → Pages**, select `main` branch (`/ (root)`), and save.

## 📬 Contact
- **GitHub:** https://github.com/anjalikanu07


⭐ If you like this project, feel free to star the repository!
