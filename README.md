# Cube 2048

Clean, minimal, mobile-first **4×4×4** 3D Cube 2048.

**Play:** [https://canop3n3r.github.io/cube-2048/](https://canop3n3r.github.io/cube-2048/)

### First-time GitHub Pages setup

The deploy workflow uses `actions/configure-pages` with `enablement: true`, but creating the Pages site still needs a one-time repo-owner action:

1. Open [Settings → Pages](https://github.com/Canop3n3r/cube-2048/settings/pages)
2. Under **Build and deployment → Source**, choose **GitHub Actions**
3. Re-run **Deploy GitHub Pages** (or push to `main`)

## Controls

- **Left / right virtual joysticks**: spin the cube (multi-touch; slower, controllable rates)
- **Flick the cube** (or arrow keys / WASD): compress & merge; tiles show path trails, then the cube locks to the nearest 90°
- Blocked flicks shake the numbered cubes
- **Undo** / **New Game** in the bottom bar


## Develop

```bash
npm install
npm test
npm run dev
npm run build
```

See [docs/design.md](docs/design.md) for architecture.
