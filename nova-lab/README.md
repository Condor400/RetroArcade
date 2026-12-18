# NOVA LAB

A standalone browser-based development workspace for NOVA. The first workspace is the Sprite Workshop.

## Open

When GitHub Pages has published the latest commit:

https://condor400.github.io/RetroArcade/nova-lab/

## Sprite Workshop v0.1

- Load local image files (PNG, WebP, JPEG, and browser-supported image formats).
- Inspect individual sprites and sprite sheets.
- Set rows, columns, and frame dimensions.
- Scrub frames or play/loop an animation at an adjustable frame rate.
- Zoom with nearest-neighbor rendering, rotate, and flip.
- Toggle a pixel grid and transparency checkerboard.
- Export the current frame or the original sprite sheet as PNG.
- Save named preview-setting presets in this browser's local storage.

## Current boundaries

- Local images are read in the browser; no image is uploaded to GitHub or a server.
- Presets store preview settings, not the source image. Re-select the image after opening the lab in a fresh browser session.
- Exported frames and sheets preserve the source pixels. View transforms are preview-only in v0.1.
- This tool does not load or execute the game.

## Planned extension points

Keep the preview engine separate from NOVA's gameplay boot process. Future modules can register isolated preview scenes for:
- ship/enemy sprite renderers;
- thrust, projectile, trail, particle, and explosion effects;
- weapon firing patterns and ability simulations;
- parameter panels, reproducible presets, and code/config export.

When common renderers are extracted from the game, expose small functions with explicit inputs (for example, a render context, position, rotation, and a configuration object). The lab should call those functions without creating a player, starting gameplay, or initializing the leaderboard.
