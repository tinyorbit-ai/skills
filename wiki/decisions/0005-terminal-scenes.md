# 0005 — Deskling in two terminal rows

The early asset pipeline described here was superseded by [[decisions/0007-orbit]].

## Context
The previous miniature had one base face. Working and multiple agents shared one wave. The terminal cannot present the desktop SVG.

## Decision
Prepare tightly cropped PNG frames offline for the private build. A keyed terminal Image and the clock play them. A refused swap changes the pane to animated Raster cells. Full panes keep their existing renderer. Distinguish the active crew from solo work even while the main turn is running.

## Why
A six-column terminal image has space for the actual character, keyboard, screen and clock. The same number of text cells supports simpler gestures everywhere else.

## Alternatives
Sending the full sheet wastes space and needs runtime cropping. Text alone loses the props. Another row makes the compact view taller.

## Consequences
The private build adds compressed frames. Keep repeated frames on screen without resending them, bound image traffic, and stop on transitions. See [[architecture]].
