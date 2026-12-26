# 2048³ — Design

## Goal

A clean, minimal, mobile-first **4×4×4** 3D **2048³**. Dual virtual joysticks spin the cube; flicks compress/merge along the nearest local axis. The cube stays at whatever free angle the sticks left it — swipes never rotate or snap orientation.

## Architecture

```
┌──────────────┐   ┌──────────────┐   ┌─────────────┐
│  Multi-touch │ → │  Game Engine │ → │  Renderer   │
│  sticks+flick│   │  (pure TS)   │   │  (Three.js) │
└──────────────┘   └──────────────┘   └─────────────┘
```

## Controls

- Document-level **Touch Events** (iOS-safe multi-touch) + mouse Pointer Events.
- Left stick: yaw + pitch. Right stick: roll + pitch. Quadratic response, ~1.55 rad/s max.
- **Desktop keyboard spin**: `W/S` pitch, `A/D` yaw, `Q/E` roll — same free-quaternion rates/inertia as the sticks (hold while tapping arrows).
- **Arrow keys** (desktop) and **flicks** (mobile) compress/merge along the nearest local axis. WASD never merges.
- Swipes/arrows never impulse-rotate or 90°-snap the cube.
- Live spin is fully decoupled from tile moves: compress never saves/restores quat or zeros ω.
- Successful compress: numbered-tile path trails; cube orientation is untouched.
- Blocked compress: every numbered cube shakes along the blocked axis.
- Hint copy: desktop `WASD / Q E spin · Arrows merge`; touch `Sticks spin · Flick cube to merge`.
- Procedural Web Audio SFX (slide / escalating merge / combo shimmer / blocked) with a persisted Sound mute toggle.

## Merge & combo VFX

Non-blocking celebrations scale with the merged value:

| Tier | Values | Feel |
|------|--------|------|
| 1 | 4 | Soft pop + glow ring + tiny sparkles |
| 2 | 8–16 | Snappier pop, crisp ring, color burst |
| 3 | 32–64 | Punchy bounce, shockwave, 3D spark burst, emissive flash |
| 4 | 128–512 | Multi-ring shockwave, particle shower, combo callout |
| 5 | 1024+ | Layered shockwaves, golden/prismatic confetti, intense glow |

Multi-merge swipes show a floating `×N COMBO!` callout. VFX never blocks the next swipe.

## Grid & rules

Classic 2048 merge in 4×4×4. Game over only when no axis has a legal move. Win at **2048³** (`8,589,934,592`). Hover/tap the title card to see the win target.

## Accessibility & layout notes

- Default camera is a slight ¾ angle so depth layers stay readable.
- Numbered tiles are translucent glass (transparent materials, `depthWrite: false`) with outlined numerals so rear tiles stay visible through the front.
- New Game confirms when the run has progress; Game Over offers Undo when available.
- Short landscape docks joysticks to side rails so the cube keeps vertical space.
- Primary controls target ≥44×44 px; viewport allows pinch-zoom while the canvas/sticks keep `touch-action: none`.

## Persistence

`localStorage` schema v2 (quaternion). v1 matrix saves migrate automatically.
