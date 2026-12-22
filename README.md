# Zenith Shell Runner

A web-based 3D endless runner built with **Three.js + TypeScript + Vite**, inspired by Subway Surfers with a turtle-ninja twist.

Developed by **Figuelia Ya'Sin** under **Zenith & Co**.

## Features
- **3-Lane Subway Surfers Core:** Smooth lane switching, jumping with coyote time & input buffering, rolling/sliding, airborne fast-drop, moving express trains, and climbable ramps onto train roofs.
- **4 Playable Turtle Ninjas** (distinct masks, back-mounted weapons & passive perks):
  - **Kaito** (Blue, Twin Blades) — `+25% Ooze Charge`
  - **Raze** (Red, Twin Sai) — `Quick Recovery` after stumbles & faster rolls
  - **Sage** (Purple, Bo Staff) — `+16% High Jump` & longer hang-time
  - **Miko** (Orange, Nunchucks) — `Pizza Magnet+` wider pull radius
- **Shell Spin Shield (Hoverboard equivalent):** Charge your Ooze meter by collecting glowing green canisters and pizza combos, then activate to smash right through obstacles.
- **Power-Ups:** Pizza Magnet, Spring Boots (Super Jump), Ooze Glider (Jetpack), and 2× Score Multiplier.
- **Stumble + Chaser Hunter:** Grazing a train or hitting a barrier puts the Armored Hunter right behind your heels — recover cleanly or get caught on a second stumble.
- **3 Seamless Biomes:** NYC Subway → Mutant Sewers → Night Rooftops with dynamic fog, sky, lighting, and procedural textures.
- **Web Audio Synth SFX & Beat:** Pitch-escalating pizza chimes, power-up fanfares, shell smash impacts, and a toggleable biome-aware groove.
- **Persistence:** High score, total pizzas, settings, and top-5 leaderboard saved in `localStorage`.

## Controls
- **Move Lanes:** `A` / `D` or `←` / `→` (or Swipe Left / Right)
- **Jump:** `W` / `↑` / `Space` (or Swipe Up)
- **Roll / Fast-Drop:** `S` / `↓` (or Swipe Down)
- **Shell Spin Shield:** `Shift` / `E` / `X` (or Double-Tap / click Shield HUD button)
- **Pause:** `P` / `Esc`
- **Quick Restart (Game Over):** `R` / `Space` / `Enter`

## Run Locally
```bash
npm install
npm run dev
```

Build for production:
```bash
npm run build
```

## Install as a PWA

The production build includes a web app manifest, install icons, and a service worker that caches the app shell and same-origin assets for offline use. Serve the built `dist/` folder over HTTPS (or localhost); service workers are disabled during Vite development.

To validate or package the app, enter its HTTPS URL at [PWABuilder](https://www.pwabuilder.com/). Ensure the deployment serves `manifest.webmanifest` and `sw.js` from the app's base path.
