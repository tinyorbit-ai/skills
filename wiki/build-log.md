# Build log

## Phase 8 — One portrait source
**Branch** `phase/8-portrait-source` → `main` in HUD 0.5.1

- Generate the two-row terminal portrait from the standing pose. The image and text paths share the new palette. Retired the prototype notice and kept the character credit. Updated [[architecture]] and [[decisions/0007-orbit]].
- **Checks** — The animation build, marketplace validation, both sets of host types and all 47 HUD tests passed. All 729 frames matched the preview. The sheet and index still match the files used by Deskling.

## Phase 7 — Bundled animations
**Branch:** `phase/7-orbit` → `main` in the HUD 0.5.0 release

- One marketplace HUD replaces the two separate plugins. The crew, approvals, jobs and optional reader share one pane. See the [installation and migration guide](../mods/hud/README.md).
- Bundled 15 animation timelines, 729 frames, the sprite sheet, icon and frame index. Updated [[architecture]] and [[decisions/0007-orbit]]. No local art pack is needed.
- **Gate** — `node mods/prepare-hud.mjs --check` and `EVALS_REQUIRE_CLI=1 node evals/static/validate.mjs` passed. Checked 47 HUD tests, both host type sets, a clean install in an isolated profile, all frame indices and all 415 distinct desktop frames.

## Phase 6 — Compact Lizard
A main or delegated reviewer can take the compact portrait. Selection, questions and approvals take priority. All 46 tests passed in the portable and private builds. The image preview matched the 36-frame review sequence. Text terminals showed four distinct poses. See [[decisions/0006-compact-lizard]].

## Phase 5 — Compact scenes
Idle, typing, agent work and a pending question have distinct animations. Tested image refusal, timer cleanup, resizing and reduced motion. All 43 tests passed. Compared 857 compact samples against 10 local sheets. See [[decisions/0005-terminal-scenes]].

## Phase 4 — HUD
HUD became the only crew plugin and `/hud` its only command. The private adapter compiles the optional scenes offline. All 40 tests passed. Verified 2,601 original frames across 14 clips. See [[decisions/0004-hud]].

## Phase 3 — Compact Clawd
The small dock, inline view and desktop widget share a two-row header. The folded pane keeps urgent actions available. All 39 tests passed. See [[decisions/0003-compact-clawd]].

## Phase 2 — Unified crew
One pane took over the crew, reader and controls. Checked the command aliases used during development, one reader call per enabled turn, stable selection and closing the pane. All 34 tests passed. See [[decisions/0002-unified-crew]].

## Phase 1 — Pixel crew
The original two plugins gained selectable roles, Lizard reviewers and distinct activity poses. Checked both surfaces and keyboard controls. See [[decisions/0001-portraits]] and [[notes/2026-12-28-crew]].
