# Cipher — 3D Password Generator

An interactive 3D mechanical cryptex password generator built with React, TypeScript, Tailwind CSS, and Three.js. Generate cryptographically secure passwords directly in the browser, inspect every character on rotating 3D tumbler rings, and export a matching Python 3 script powered by `secrets`.

**Live Demos:** [Vercel →](https://cipher-3d-password-generator.vercel.app) · [Render →](https://cipher-3d-password-generator.onrender.com)

---

## Screenshots

### Dark Mode
![Cipher 3D Password Generator — Dark Mode](./docs/screenshots/dark-mode.jpg)

### Light Mode
![Cipher 3D Password Generator — Light Mode](./docs/screenshots/light-mode.jpg)

---

## Highlights

| Feature | Details |
| :--- | :--- |
| **Interactive 3D Cryptex** | Multi-part Three.js assembly with procedural PBR metals, stone plinth, orbit controls, clickable rings, and a pull-to-generate crank |
| **Cryptographic Security** | Uses `window.crypto.getRandomValues` with unbiased rejection sampling and guarantees one character per enabled class |
| **Custom Complexity** | Lengths `4–32`, uppercase/lowercase/digits/symbols toggles, ambiguous character filter (`0 O 1 l I`), and 4 quick presets |
| **Audio & Haptics** | Procedural Web Audio API sound effects on every interaction and tactile `navigator.vibrate` patterns with mute toggles |
| **Animations** | Spring-cascade tumbler spins, scramble reveal, and an optical sweep with burst particles on copy |
| **Light & Dark Mode** | Synchronized theme switch that crossfades both the UI and the 3D studio lighting, metals, and engraved glyphs |
| **History & Python Export** | Browser-local history drawer (`localStorage`) and a live-synced `password_generator.py` script you can copy or download |

---

## Controls & Shortcuts

| Action | Input |
| :--- | :--- |
| Orbit 3D view | Drag |
| Re-roll a single character | Click any 3D tumbler ring |
| Generate new password | Click the side crank or press `Space` |
| Collapse / expand controls | Press `H` |
| Close History or Python drawer | Press `Esc` |

---

## Local Development

```bash
npm install
npm run dev
```

| Script | Purpose |
| :--- | :--- |
| `npm run dev` | Start Vite dev server on port 3000 |
| `npm run build` | Build production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Type-check with TypeScript (`tsc --noEmit`) |

---

## Deployment

Both `vercel.json` and `render.yaml` are included and require **no environment variables**.

### Vercel
1. Go to [vercel.com/new](https://vercel.com/new) and import this repository.
2. Confirm settings: **Build Command** `npm run build` · **Output Directory** `dist`.
3. Click **Deploy**.

### Render
1. Go to [dashboard.render.com](https://dashboard.render.com) → **New** → **Static Site** (or **Blueprint** to auto-detect `render.yaml`).
2. Confirm settings: **Build Command** `npm install && npm run build` · **Publish Directory** `dist`.
3. Click **Create Static Site**.

---

## Companion Python Script

Open the **Python** tab inside the app to copy or download `password_generator.py` pre-configured with your exact length and complexity settings, then run:

```bash
python3 password_generator.py
```

---

## Privacy

All passwords and history entries are generated and stored locally in your browser. Nothing is transmitted to a server.
