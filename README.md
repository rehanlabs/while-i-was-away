# While I Was Away — Floor One

An interactive 3D web prototype built with **Vite + TypeScript + Three.js + custom GLSL** exploring atmospheric worldbuilding, animated CC0 characters, and delegated behavioral proxy agents.

> **Live Preview (Desktop & Mobile):** https://rehanlabs.github.io/while-i-was-away/

## Current Stage: Step 2 — Living 3D Guild Plaza
* Stylized stone courtyard & guild trade stall built from **CC0 KayKit 3D `.glb` assets**
* Embedded **GLSL Floor-Transition Gate** shader with dynamic mood color blending
* Rigged animated characters (`Mage`, `Knight`, `Rogue_Hooded`) via `THREE.AnimationMixer` with walk-to-idle crossfades
* Adaptive mobile-first performance (capped DPR, adaptive shadows, half-res bloom on touch devices)
* **Interactive Preview Bar:** `Twilight` / `Midnight (Proxy)` / `Dawn`, `Orbit` / `Stall POV` / `Gate`, `Walk Visitor`, and `[H]` clean view toggle

## Local Development
```bash
npm install
npm run dev       # Local dev server
npm run build     # Typecheck + production build (dist/)
npm run preview   # Preview production build
```

## Asset Credits & License
* Source Code: **MIT License** (see [LICENSE](LICENSE))
* 3D Assets: **CC0 1.0 Universal (Public Domain)** by Kay Lousberg (**KayKit**) — see [public/assets/CREDITS_CC0.md](public/assets/CREDITS_CC0.md)
