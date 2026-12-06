# GTA 2 — Top-Down Mayhem

A complete, playable GTA 2-style open-world game for the browser. Everything is procedural: the city, the traffic, the pedestrians, the weapons, and the sound effects. No external assets or build step.

## Play

```bash
python3 -m http.server 3002
```

Then open <http://localhost:3002>. (Use any static server; ES modules need HTTP rather than `file://`.)

## Controls

| Input | Action |
| --- | --- |
| `WASD` / arrows | Move on foot, drive |
| Mouse | Aim |
| Left click | Shoot |
| `E` | Enter / exit a vehicle, answer a payphone |
| `Space` | Sprint / handbrake |
| `1` `2` `3` / wheel | Pistol, SMG, shotgun |
| `M` | City map |
| `Esc` / `P` | Pause |

Touch devices get dual sticks (move / aim), fire, enter, swap, map, and pause buttons.

## Features

- A 4,096 × 4,096 procedurally generated city with roads, sidewalks, parks, parking lots, rooftops, neon signs, street lamps, rain, and lightning.
- Seven vehicle classes with arcade handling, collisions, damage, smoke, fire, explosions, and carjacking.
- Pedestrians with sidewalk routes and panic AI, police on foot and in cruisers, a five-star wanted system, and a siren.
- Three weapons, pickups for health, armor, ammo, cash, and the shotgun.
- Five payphone jobs — courier, rampage, hit, grand theft auto, and kingpin — plus endless repeatable work after the finale.
- Health / armor / cash / score HUD, live minimap, full city map, mission timer and off-screen objective arrow.
- Synthesized audio: city ambience, rain, engines, sirens, gunfire, explosions, and pickups.
- Responsive layout and touch controls, including a compact landscape HUD.

## Tech

Vanilla ES modules and a single 2D canvas. The world is rendered into cached 1024 px chunks; vehicles, characters, effects, and lighting are drawn per frame. `js/core.js` holds the world generator, input, and audio; `js/game.js` holds the simulation, AI, missions, rendering, and UI.

<!-- omgithub:readme:start -->
## 🚀 Build, play, and remix with OMGithub

**Created using [OMGithub.com](https://go.ondev.store/).**

[![OMGithub](https://img.shields.io/badge/OMGithub-Open%20project-orange?style=for-the-badge)](https://go.ondev.store/Daky20/PlayGround)
[![GitHub](https://img.shields.io/badge/GitHub-Source-181717?logo=github&style=for-the-badge)](https://github.com/Daky20/PlayGround)

- 🎮 [Open the project](https://go.ondev.store/Daky20/PlayGround).
- ✨ [Remix this project](https://go.ondev.store/Daky20/PlayGround?remix=1).
- 💻 [Explore the source](https://github.com/Daky20/PlayGround).
- 🛠️ [Check build runs](https://github.com/Daky20/PlayGround/actions).
- 🐛 [Report an issue](https://github.com/Daky20/PlayGround/issues).
- 👤 [Explore the creator's projects](https://go.ondev.store/Daky20).
- 🌍 [Create with OMGithub](https://go.ondev.store/).
<!-- omgithub:readme:end -->
