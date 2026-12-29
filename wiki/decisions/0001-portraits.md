# 0001 — Draw from one pixel grid

The early asset pipeline described here was superseded by [[decisions/0007-orbit]].

## Context
The user chose the crew for both installed mods and supplied the Deskling reference. The Claude Code host installs each mod separately.

## Decision
Use a small local grid per pose. Render the same pixels as SVG on desktop and half-block cells on the terminal. Keep portraits optional in layout. Preserve all text and controls. Attribute Busy Clawd and keep the upstream notice alongside each plugin.

## Why
The frame is deterministic and needs no image files, shell, filesystem access or additional model. Test the same shapes under both renderers.

## Alternatives considered
- Text glyphs alone (small) reuse all controls and cost one column. They lose the supplied silhouette and fine details.
- A separate panel (large) gains room and independent scrolling. It needs another install and a second channel for the activity.
- Inline portraits (medium) preserve focus and reuse state. They require two encodings and care at narrow widths.

## Consequences
The renderer must ship inside each independent plugin. Keep the two copies aligned with a check. Render only constant art in SVG. Use typed agent metadata before short labels when choosing a role. A quiet agent alone never implies a permission request.

## Role signals
Lizard is itself a skill in this repo. Its deep reviews can use general-purpose helpers. Recognise explicit reviewer types or names first. For generic agents also accept a clear review assignment at the start of the short task label. A name like "preview" or a path containing "review" is insufficient. HUD can recognise the actual Lizard invocation. Keep free text outside the drawing.
