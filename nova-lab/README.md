# NOVA LAB

A standalone browser-based development workspace for NOVA. The first workspace is the Sprite Workshop.

## Open

https://condor400.github.io/RetroArcade/nova-lab/

## Sprite Workshop v0.2

- Load multiple local image files and switch between them during a session.
- Inspect individual sprites and sprite sheets.
- Set rows, columns, and frame dimensions.
- Scrub frames or play/loop an animation at an adjustable target frame rate.
- View measured animation update FPS separately from the selected playback rate.
- Zoom with nearest-neighbor rendering, rotate, and flip.
- Toggle a pixel grid and transparency checkerboard.
- Export the current frame or the original sprite sheet as PNG.
- Save named preview-setting presets in this browser's local storage.

## Architecture

- `index.html` contains the workshop shell and controls.
- `css/lab.css` contains the presentation layer.
- `js/app.js` is the application entry point.
- `js/tools/sprite-workshop.js` contains the isolated Sprite Workshop module.

The preview canvas, filmstrip, and statistics update independently. Filmstrip thumbnails are generated when the asset or sheet layout changes, not on every animation frame. Playback uses `requestAnimationFrame` with elapsed-time accumulation, so it is not tied to a specific display refresh rate.

## Current boundaries

- Local images are read in the browser; no image is uploaded to GitHub or a server.
- Multiple loaded assets remain in memory for the current browser session only.
- Presets store preview settings, not source images. Re-select images after opening the lab in a fresh browser session.
- Exported frames and sheets preserve source pixels. View transforms are preview-only.
- This tool does not load or execute the game. No game files are imported or modified.

## Planned extension points

Future modules can register isolated preview scenes for ship/enemy renderers, thrust, projectile, trail, particle and explosion effects, weapon firing patterns, and ability simulations. Shared renderers should expose small functions with explicit inputs such as a render context, position, rotation, and configuration object. NOVA LAB should call those functions without creating a player, starting gameplay, or initializing the leaderboard.
