# Cube 2048 — Design

## Goal

A clean, minimal, mobile-first **4×4×4** 3D Cube 2048. Dual virtual joysticks spin the cube; flicks compress/merge along the nearest local axis. After each successful swipe the cube locks to a discrete 90° pose so tile motion stays readable.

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
- Flick the cube (or arrows / WASD) to compress.
- Successful swipe: freeze spin → animate numbered tiles along path trails → snap/lock to nearest 90°.
- Blocked swipe: every numbered cube shakes along the blocked axis.

## Grid & rules

Classic 2048 merge in 4×4×4. Game over only when no axis has a legal move. Win at 2048.

## Persistence

`localStorage` schema v2 (quaternion). v1 matrix saves migrate automatically.
