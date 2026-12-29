# While I Was Away — Concourse 01

A monumental brutalist-ethereal 3D Tower Concourse built with **Vite + TypeScript + Three.js + Hand-Written GLSL + OfflineAudioContext** — zero heavy external asset downloads, zero runtime API keys, engineered for smooth **60 FPS** desktop & mobile browsers.

> **Live Playable Preview:** https://rehanlabs.github.io/while-i-was-away/

## Current Stage: Step A — Living Walkable 3D World
* **`60m × 60m` Wet-Obsidian Plaza:** Procedural `512px` PBR diffuse, rain-sheen roughness & bump maps paired with a baked **PMREM twilight sky environment** for crisp metallic & wet-stone reflections
* **Monumental Architecture:** **24 towering fluted basalt monoliths** rendered in 1 `InstancedMesh` draw call + a **32m Central Ascension Spire** with counter-rotating obsidian/brass rings, custom **GLSL plasma Rift Core**, and volumetric god-rays
* **Living Inhabited Plaza:** **4 Exchange Pavilions** (`YOUR PAVILION`, `WEST EXCHANGE`, `EAST ARCHIVE`, `NORTH BROKER`) + **12 autonomous sleek `1.85m` articulated citizens** roaming between hubs
* **Unified 3rd-Person Controller:** Camera-relative `WASD`/Arrows + `Shift` sprint + mouse-drag orbit + scroll zoom on desktop; **floating virtual thumbstick + drag orbit** on mobile
* **Studio-Mastered Audio & VFX:** `DynamicsCompressor` master bus, pre-rendered 16-bar Dorian ambient soundtrack (`OfflineAudioContext`, 0% per-frame CPU) with auto-ducking, inharmonic bell foley, stride-synced wet-stone footsteps, haptics, expanding shockwave rings, tapered light streaks & Gaussian sparkles

## Local Development
```bash
npm install
npm run dev       # Local dev server
npm run build     # Strict TypeScript check + production bundle (dist/)
npm run preview   # Preview production build
```

## License
MIT (see [LICENSE](LICENSE)) — 100% procedural geometry, PBR textures, GLSL shaders, and synthesized Web Audio.
