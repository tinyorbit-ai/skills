# 0007 — Bundled animations in every HUD installation

## Context
The previous build needed a separately installed animation pack. Its artwork could not be assumed to share the code licence. The marketplace should deliver a working crew on its own.

## Decision
Adapt the approved portrait on a 48 × 32 pixel grid. Preserve the coral silhouette and put one white glint in each black eye. Draw new gestures and props independently of the earlier animation pack. Review the compact animations before publishing. Keep the existing original Lizard reviewer. Render PNG and SVG frames offline from the same source. Draw a dedicated text version for tmux.

## Why
Four pixels per square of the supplied silhouette leave room for the eye glints. The text fallback has only two colours per cell. It keeps the dark eye shape without the glint. A shared renderer keeps the preview and plugin frames aligned. The plugin needs no network, build tool or local file access at runtime.

## Alternatives
A separate local package complicates upgrades. Recolouring the earlier sheets keeps the same underlying drawing. A full-size sheet in a hook would require runtime cropping. Dedicated text gestures stay recognizable in six columns.

## Consequences
Rebuild with `node mods/prepare-hud.mjs` after editing sprites and check the generated artifacts before release. See [[architecture]].

## Terminal and desktop reuse
The full terminal silhouette comes from a 12 × 8 sample of the same resting pose. The two-row fallback keeps its own quadrant glyphs. The sprite sheet and frame index also serve as offline inputs to Deskling Personal. Their consumers do not need a third-party animation package.
