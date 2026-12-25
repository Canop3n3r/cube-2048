# 2048³

Clean, minimal, mobile-first **4×4×4** 3D **2048³**. Win by reaching **2048³** (`8,589,934,592`) — hover or tap the title to see the target.

**Play:** [https://canop3n3r.github.io/cube-2048/](https://canop3n3r.github.io/cube-2048/)

### First-time GitHub Pages setup

The deploy workflow uses `actions/configure-pages` with `enablement: true`, but creating the Pages site still needs a one-time repo-owner action:

1. Open [Settings → Pages](https://github.com/Canop3n3r/cube-2048/settings/pages)
2. Under **Build and deployment → Source**, choose **GitHub Actions**
3. Re-run **Deploy GitHub Pages** (or push to `main`)

## Controls

- **Left / right virtual joysticks** (mobile): spin the cube (multi-touch; slower, controllable rates)
- **WASD / Q E** (desktop): pitch / yaw / roll with the same free-spin feel as the sticks
- **Flick the cube** (mobile) or **Arrow keys** (desktop): compress & merge along the nearest local axis (no cube snap)
- Blocked flicks shake the numbered cubes; merges get escalating combo VFX + chimes
- **Sound** toggle mutes procedural SFX (persisted)
- **Undo** / **New Game** in the bottom bar


## Develop

```bash
npm install
npm test
npm run dev
npm run build
```

See [docs/design.md](docs/design.md) for architecture.
