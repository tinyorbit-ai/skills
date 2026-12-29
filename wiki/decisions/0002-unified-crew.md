# 0002 — One crew pane

## Context
The first combined build had one mod for agents and attention, with two ways to open it. This supersedes the separate packaging in [[0001-portraits]].

## Decision
This intermediate decision was superseded by [[0004-hud]]. The first build kept the agent-atc identity. Register /atc and /hud against a single pane. Put live portraits first, urgent items next, then selected agent details and session context. Leave digits for agents when both kinds of action exist. The reader is opt-in for existing ATC users. Preserve the reader setting when moving an existing installation.

## Why
Both commands were familiar to existing users. A single owner can keep the band hidden while the pane is visible and stop all animation on close. A combined upgrade must not start paid reads for someone who installed only agent control.

## Alternatives
- A dispatcher over two plugins takes less work but keeps two installs, conflicting hotkeys and separate pane state.
- A new plugin identity isolates migration but discards both existing settings namespaces and adds a third install to manage.

## Consequences
Only one package can own the handlers. For current installation instructions see [[0004-hud]]. A local install keeps the original marketplace available. The old HUD's in-memory board does not move across plugins.
