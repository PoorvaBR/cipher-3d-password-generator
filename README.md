# Cipher — 3D Password Generator

An interactive 3D mechanical cryptex password generator built with React, TypeScript, Tailwind CSS, and Three.js. It generates cryptographically secure passwords directly in the browser and includes a live-synced Python 3 companion script using Python's `secrets` module.

## Features

- **Interactive 3D Cryptex (Three.js):** Procedural brass, steel, stone, and brushed-metal PBR assembly with orbit controls, dynamic ring spacing for lengths 4–32, clickable individual tumbler rings to re-roll single characters, and a clickable side crank to regenerate the full password.
- **Cryptographically Secure Generation:** Uses `window.crypto.getRandomValues` with unbiased rejection sampling and guarantees at least one character from each enabled class.
- **Length, Complexity & Presets:** Adjust length (4–32), toggle uppercase, lowercase, digits, symbols, and ambiguous character filtering (`0`, `O`, `1`, `l`, `I`), or pick presets (`Balanced`, `PIN`, `Readable`, `Maximum`).
- **Animations & Feedback:** Spring-cascade tumbler spin animations, luminous copy sweep with burst particles, synthesized Web Audio API sound effects on every interaction, and haptic feedback via `navigator.vibrate`.
- **Light & Dark Mode:** Crossfades both the UI and the 3D studio lighting, plinth, metals, and engraved ring glyphs between Light Gallery and Dark Obsidian themes.
- **Local History & Python 3 Code:** View or copy recently generated passwords stored only in `localStorage`, and copy or download a matching `password_generator.py` script using `secrets`.

## Controls & Shortcuts

- **Drag** on the 3D viewport to orbit around the cryptex
- **Click a 3D ring** to spin and replace that single character
- **Click the side crank** or press **Space** to generate a new password
- **H** to collapse or expand the bottom control dock
- **Esc** to close the History or Python drawer

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

Type-check:

```bash
npm run lint
```

## Deploy to Vercel

1. Push this repository to GitHub (using the GitHub action in this workspace or `git push`).
2. Go to [vercel.com/new](https://vercel.com/new) and import your GitHub repository.
3. Vercel automatically detects Vite and reads `vercel.json`:
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Click **Deploy**. No environment variables are required.

## Deploy to Render

1. Push this repository to GitHub.
2. Go to [dashboard.render.com](https://dashboard.render.com) → **New** → **Static Site** (or **Blueprint** to use `render.yaml` automatically).
3. Connect your GitHub repository and verify the settings:
   - **Build Command:** `npm install && npm run build`
   - **Publish Directory:** `dist`
4. Click **Create Static Site**. No environment variables are required.

## Companion Python Script

You can download `password_generator.py` straight from the **Python** tab inside the app and run it with Python 3:

```bash
python3 password_generator.py
```

## Privacy

All passwords and history entries are generated and stored locally in your browser. Nothing is sent to a server.
