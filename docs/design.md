# Cube 2048 — Design

## Goal

A clean, minimal, mobile-first **4×4×4** 3D Cube 2048 playable in the browser (PWA / GitHub Pages). Tiles live in a transparent volumetric cube; swipes both slide/merge tiles and roll the cube 90°, so all three axes stay reachable with only four screen directions.

## Architecture

```
┌─────────────┐   ┌──────────────┐   ┌─────────────┐
│  Input      │ → │  Game Engine │ → │  Renderer   │
│  (touch /   │   │  (pure TS)   │   │  (Three.js) │
│   keyboard) │   └──────────────┘   └─────────────┐
└─────────────┘          │                         │
                         ▼                         │
                  localStorage / HUD  ←────────────┘
```

- **`src/engine/`** — pure logic: grid, slide/merge, 24-state orientation group, screen→local axis map, nearest-90° snap, undo, serialize, 3-axis game-over. No DOM / WebGL.
- **`src/render/`** — Three.js scene, wireframe, tile meshes, animations.
- **`src/input/`** — swipe vs hold-orbit gesture classifier; keyboard.
- **`src/ui/`** — HUD, win/lose overlays, persistence.

## Grid & rules

- Cells: `x, y, z ∈ {0,1,2,3}` (64 cells). Value `0` = empty.
- Slide along one local axis (`±X`, `±Y`, `±Z`) with classic 2048 merge (each tile merges at most once per move). Score += merged value.
- Spawn: after a successful move, `2` (90%) or `4` (10%) in a random empty cell.
- **Game over** only when no legal slide exists on any of the six signed axes.
- **Win** at first reaching `2048`; overlay offers Keep Playing / New Game.

## Orientation (24-element cube group)

Orientation is a proper rotation matrix with entries in `{-1,0,1}` (cube symmetry group, 24 states).

- Camera: look from `+Z` toward origin, `+Y` up.
- Screen swipe → world vector: Right `+X`, Left `−X`, Up `+Y`, Down `−Y`.
- Local slide axis = `Rᵀ · worldSwipe` (nearest signed local axis).
- After a successful move, **tumble** 90° so the near face follows the swipe:
  - Right → +90° about world `Y`; Left → −90° about `Y`
  - Up → −90° about world `X`; Down → +90° about `X`
- Hold-drag: free orbit (quaternion); on release, snap to nearest of the 24 discrete orientations (no move, no spawn).

## Gestures

| Gesture | Detection | Effect |
|--------|-----------|--------|
| Quick swipe | Short duration / high velocity | **Slide tiles first** (cube still), then 90° roll, then spawn pop |
| Hold-drag | Longer press then move | Free orbit; snap on release |
| Blocked swipe | No tiles moved | Subtle shake; no rotate / spawn |

## UI / PWA

- Full-viewport portrait (`100dvh`), `touch-action: none`, no overscroll bounce, safe-area insets.
- HUD: Score, Best, Undo (≥1 step: board + score + orientation), New Game.
- Persist board, orientation, score, best, won/keep-playing in `localStorage`.
- `manifest.webmanifest`, theme-color, apple-mobile-web-app meta, icons.

## Visuals

- Dark sleek background; minimal outer wireframe / corner ticks.
- Tiles: rounded cubes ~65–70% of cell size; numbers on all 6 faces.
- Low values (2/4/8): softer, translucent; high values: vivid color + subtle glow.

## Testing & deploy

- Unit tests (`vitest`) cover engine thoroughly.
- GitHub Actions → GitHub Pages on every push to `main`.
