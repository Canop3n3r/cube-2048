# Cube 2048 — Design

## Goal

A clean, minimal, mobile-first **4×4×4** 3D Cube 2048. Dual virtual joysticks spin the cube freely; flicks on the cube compress/merge along the nearest local axis through the live orientation.

## Architecture

```
┌──────────────┐   ┌──────────────┐   ┌─────────────┐
│  Joysticks + │ → │  Game Engine │ → │  Renderer   │
│  Flick / KB  │   │  (pure TS)   │   │  (Three.js) │
└──────────────┘   └──────────────┘   └─────────────┘
```

- **`src/engine/`** — pure logic: grid, slide/merge, free quaternion orientation helpers, screen-vector→local-axis projection, compress (no snap), undo, serialize.
- **`src/render/`** — Three.js scene, continuous quaternion + angular velocity / damping, tile meshes.
- **`src/input/`** — dual virtual joysticks (per-`pointerId`), multi-touch flick on canvas, keyboard.
- **`src/ui/`** — HUD, overlays, persistence.

## Grid & rules

- Cells: `x, y, z ∈ {0,1,2,3}` (64 cells). Value `0` = empty.
- Compress along one local axis (`±X`, `±Y`, `±Z`) with classic 2048 merge. Score += merged value.
- Spawn after a successful compress: `2` (90%) or `4` (10%).
- **Game over** only when no legal slide exists on any of the six signed axes.
- **Win** at first reaching `2048`.

## Free orientation (no snapping)

Orientation is a **unit quaternion** (continuous). Joysticks drive world-space angular velocity with inertia damping on release. Wherever you stop, it stays — **no** 90° / nearest-face snap.

- Left stick: yaw (Y) + pitch (X)
- Right stick: roll (Z) + pitch (X)
- Both sticks combine for full 3-axis spin

## Flick-to-compress

Screen flick vector `(dx, -dy, 0)` is projected through `Rᵀ` (inverse of the live quaternion) to the closest of 6 local axes, then compress/merge runs. A small rotational impulse nudges the cube in the flick direction (never a discrete tumble). Tile anim ~100ms; consecutive flicks interrupt prior anim.

Keyboard arrows / WASD compress via the same projection using cardinal screen directions.

## UI / PWA

- Full-viewport portrait (`100dvh`), cube above a bottom control bar with two joysticks + Undo / New Game.
- `touch-action: none`, no overscroll bounce, safe-area insets.
- Persist board, free quaternion, score, best in `localStorage` (schema v2).

## Testing & deploy

- Unit tests (`vitest`) cover engine, quaternion math, flick projection, multi-touch pointer registry.
- GitHub Actions → GitHub Pages on push to `main`.
