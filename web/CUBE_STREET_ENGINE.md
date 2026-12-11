# CUBE STREET ENGINE (CSE) — V1

A private, single-player street-driving prototype for the Dog Fight War web project.

## V1 scope
- Fixed 30 Hz vehicle simulation core.
- Forward, reverse, steering, braking and coasting.
- First-person and third-person camera state.
- Route-checkpoint callbacks so a panorama adapter can advance to the next permitted Street View panorama.
- No traffic, pedestrians, combat, multiplayer, or bus in V1.

## Important imagery boundary
The current project already has `web/src/streetview.js`, which displays Google Street View using Google's official Maps JavaScript viewer. Keep Google imagery inside that official viewer. Do not capture, download, cache, extract, repaint, inpaint, or interpolate Google Street View imagery into a separate rendered scene. Personal/private use does not remove provider terms.

The CSE driving core is intentionally imagery-provider-agnostic. To support clean roads and generated intermediate frames, use panoramas that the project owner has the right to download and modify (for example, user-captured 360° photos or a suitably licensed imagery source). The cleanup pipeline can then detect/remove other vehicles and temporally stabilize the inpainting across neighboring frames.

## Current implementation
- `src/cube-street-engine.js`: deterministic fixed-step vehicle motion and route checkpoint state.
- `tests/street-engine.test.mjs`: Node smoke tests.
- Existing `src/streetview.js` remains unchanged; no Google imagery processing is added.

## Run tests
From `web/`:

```sh
node tests/street-engine.test.mjs
```

## Next milestone
Build a standalone driving screen and a panorama adapter. The adapter must keep provider imagery within its allowed viewer, or accept locally supplied/licensed 360° assets for the clean-road pipeline.
