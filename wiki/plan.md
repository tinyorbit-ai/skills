# Plan — pixel crew
**Base branch:** `main`
**Discipline:** Use a phase branch. The historical stages below document the prototypes. Phase 4 retired the early ATC aliases.
**Parked until the evidence decision:** Further polish or expansion beyond the crew.

## Risk contracts
### Risk — surface parity
**Hypothesis:** Both host surfaces can show the same character without losing navigation.
**Falsification gate:** Mount both panes on desktop and terminal and press a reviewer. Fail on missing art, inaccessible controls or changed question band height.
**Fallback:** Keep compact text for constrained layouts.
**Trigger:** A narrow pane drops a control or the host rejects a tree.
**Last cheap decision phase:** Phase 1 — the first visual addition.

## Phase 1 — Pixel crew
**Branch:** `phase/1-pixel-crew`
**Goal:** Recognise the Deskling crew and reviewer lizards in ATC and see a captain react to HUD state. See [[brief]].
**Risks retired:** surface parity
**Verifiable gate:** `node evals/static/validate.mjs` passes both plugin suites. Mount both panes on terminal and desktop in tests: an explicit reviewer type renders the lime lizard with its coiled tail and lens; agents without a review assignment render a coral Clawd with role kit; HUD state changes the captain pose; selection, message and Stop still work; the HUD question band remains one row. The art test passes only when all SVG/grid output comes from finite local constants and typed role/pose values, never prompts, descriptions, tool input, paths or URLs; the feature makes no network request or external asset load. Inspect the rendered frames on both surfaces before the human evidence gate. The static validator confirms both manifests and marketplace versions agree.
**Design:** follow DESIGN.md
**Design acceptance:** On desktop and terminal, native agent text remains the first scan path and the portrait is a secondary cue; role, status and pending-decision state stay readable without colour, motion or art. Preserve the existing keyboard path and visible focus for selection, message and Stop.
**Human evidence gate:** A user picks and messages a reviewer during a mixed run. Record whether he picked the right one and decide go/change/stop before expansion.
**Work:**
- Map live agents and lifecycle events into distinct portraits and statuses. Use the role signals in [[decisions/0001-portraits]]. Check explicit reviewer types, named Lizard, generic review assignments and unrelated names like preview. Keep message, stop and keyboard controls. See [[brief]].
- Show a captain in HUD while keeping its question band and motion options. Test the poses and the Lizard skill signal. See [[brief]].
- Keep the new portrait renderer local and deterministic: use only finite constants plus the supplied Deskling reference; do not load assets or make network requests. Pass only typed role and pose values into the renderer. Do not pass prompts, descriptions, tool input, paths or URLs into art markup. See [[architecture]].
- Check each independent plugin, include attribution and match marketplace versions. See [[decisions/0001-portraits]].
**Decisions:** [[decisions/0001-portraits]]

## Phase 2 — Unified crew
**Branch:** `phase/2-unified-crew`
**Goal:** Replace two plugins with one installed local mod. Both commands open one pane.
**Risks retired:** conflicting commands, duplicate reads, overlapping number keys, stale state after close.
**Verifiable gate:** `EVALS_REQUIRE_CLI=1 node evals/static/validate.mjs` validates the marketplace and the combined suite. Mount mixed agent and HUD state on both surfaces. Check both aliases, shared close, one reader call, unique keys, selection, Message, Stop and HUD clear with a selected agent. Verify the installed files and both command registrations in a fresh session.
**Design:** follow DESIGN.md
**Design acceptance:** One crew strip, then attention with warnings, then selected details and context. Small panes keep all controls without art.
**Work:**
- Combine the two modules behind a single pane, with a single artwork source and one owner for open, close and automatic display. Keep the closed question band. Preserve existing reader and agent behavior.
- Keep an explicit reader switch to avoid silently adding model use for ATC-only users. Never send agent state to the reader.
- Replace the active pair with one user-scoped build, match existing options and leave unrelated plugins alone.
- Opening either shortcut uses the same id. Closing either restores the band. Clearing either resets session items, leaves agents alone and discards any pending read from before clear. Verify the default reader makes zero calls.
- One strip on desktop and terminal. Empty crew → captain. Full crew → selected agents and pending approvals have priority. Reader busy or failed → keep the crew and show the state. Approval plus question → both under attention. Selected → trail and controls before the full tree. Agent keys 1–9, first question A when agents are present, otherwise digits. Tab reaches the rest.
- Validate a staged install before the switch. Keep the two previous builds available for rollback. Verify exactly one enabled owner. Document install, model use, shortcuts and migration.
**Decisions:** [[decisions/0002-unified-crew]]

## Phase 3 — Compact Clawd
**Branch:** `phase/3-compact-clawd`
**Goal:** Keep Clawd visible with less space in Claude Code's compact views.
**Design:** follow DESIGN.md and [[decisions/0003-compact-clawd]]
**Design acceptance:** Two lines for an idle inline pane and a minimized widget. Agent actions and questions take priority over history. The closed question band stays one row.
**Work:**
- Use a compact portrait and status in small docks, inline panes and desktop widgets. Keep the existing wide crew. Avoid the empty success box, banner and footer in compact mode.
- Keep critical actions, a clear way to read more, both shortcuts, the existing reader settings and the motion switch. Test resize and motion cleanup. No extra reads or network assets.
- Verify and upgrade the installed local build only.
**Verifiable gate:** `EVALS_REQUIRE_CLI=1 node evals/static/validate.mjs` passes with a mounted small pane, narrow desktop widget, inline terminal, expansion and preserved agent controls. Check the installed files and run the installed suite.
**Decisions:** [[decisions/0003-compact-clawd]]

## Phase 4 — HUD
**Branch:** `phase/4-hud`
**Goal:** One HUD command, recognizable Deskling Clawd, all the existing controls.
**Design:** follow DESIGN.md and [[decisions/0004-hud]]
**Design acceptance:** Compare against Deskling Personal stand and work sheets. Keep the two-line glance and four feet. Lizard stays visible on review.
**Work:**
- Move the mod and marketplace entry to hud. One command, pane, state owner, reader and status line. Test and sync Claude and Codex instructions.
- Give the compact and full terminal portraits Deskling proportions. Prepare real offline Deskling scenes for the local desktop install. Keep a portable fallback and keep private art out of Git.
- Stage, verify and migrate the local plugin, preserving settings and retained data. Keep a local rollback.
**Verifiable gate:** `EVALS_REQUIRE_CLI=1 node evals/static/validate.mjs` passes with one HUD command. Verify staged and installed suites, private artwork, compact dimensions, motion off and headless registration.
**Decisions:** [[decisions/0004-hud]]

## Phase 5 — Compact scenes
**Branch:** `phase/5-compact-scenes`
**Goal:** Recognise idle, solo work, running agents and a question from the compact portrait alone.
**Design:** follow DESIGN.md and [[decisions/0005-terminal-scenes]]
**Design acceptance:** Keep two rows and six columns. Use the user's Deskling frames where images work. In text terminals preserve distinct stills, movement and the four feet at rest.
**Work:**
- Prepare local PNG frames with the existing offline adapter. No private art in the repository. No new reader calls or client settings.
- Replace compact waving with state-specific movement. Respect motion off. Stop on close or resize, ignore old paint results and recover if the terminal refuses images.
- Test both paths and install the verified private build. Show animated samples.
**Verifiable gate:** `EVALS_REQUIRE_CLI=1 node evals/static/validate.mjs` passes with four distinct compact states and timer cleanup. Exercise the private build and simulate image denial. Verify installed files.
**Decisions:** [[decisions/0005-terminal-scenes]]

## Phase 6 — Compact Lizard
**Branch:** `phase/6-compact-lizard`
**Goal:** Recognise a code review in the compact pane, including a delegated reviewer in a mixed crew.
**Design:** follow DESIGN.md and [[decisions/0006-compact-lizard]]
**Design acceptance:** One lime reviewer with a scanning lens. Keep six columns, two rows, existing agent numbers and attention priority.
**Work:**
- Derive the compact reviewer from current roles. Restore the appropriate Clawd scene when review ends.
- Reuse the full reviewer drawing in the local build and provide a moving text version for tmux.
- Test both surfaces and install locally without changing settings.
**Verifiable gate:** `EVALS_REQUIRE_CLI=1 node evals/static/validate.mjs` passes. Exercise main and delegated review, mixed crews, attention, handoff, text fallback and motion off. Check the installed files.
**Decisions:** [[decisions/0006-compact-lizard]]

## Phase 7 — Bundled animations
**Branch:** `phase/7-orbit`
**Goal:** Publish the new animations and install HUD from the official marketplace.
**Design:** follow DESIGN.md and [[decisions/0007-orbit]]
**Design acceptance:** Use the approved portrait with black eyes and white glints. Review the compact animations before pushing. Keep text readable, attention first and the six-column, two-row budget.
**Work:**
- Build the poses from the supplied portrait. Preview the nine compact states separately from the six additional agent poses. Use the existing original Lizard for code review.
- Generate an atlas, the runtime module and independent text poses. Keep the earlier art and build history out of the public branch.
- Test both renderers, motion off and clean installation. Push the release and switch the user installation to the official marketplace with settings intact.
**Verifiable gate:** `node mods/prepare-hud.mjs --check` and `EVALS_REQUIRE_CLI=1 node evals/static/validate.mjs` pass. Inspect the animations and verify the installed files.
**Decisions:** [[decisions/0007-orbit]]

## Phase 8 — One portrait source
**Branch:** `phase/8-portrait-source`
**Goal:** Keep the HUD and Deskling on the same approved art without an external prototype dependency.
**Design:** follow DESIGN.md and [[decisions/0007-orbit]]
**Design acceptance:** Keep all 729 frame pixels intact. Preserve the two-row text fallback and four feet.
**Work:**
- Derive the terminal silhouette from the new idle pose and align the palette.
- Update the unused prototype attribution while retaining character ownership.
- Check the release sheet and frame index against the existing consumer.
**Verifiable gate:** `node mods/prepare-hud.mjs --check` and `EVALS_REQUIRE_CLI=1 node evals/static/validate.mjs` pass.
**Decisions:** [[decisions/0007-orbit]]

## Review
**Lock status:** locked
**Size (before → after hardening):** phases 1→1 · risk contracts 1→1 · parts 4→4
**Mode:** --auto
**Personas run:** eng, security, design, dx (no new CLI surface), economy
### Findings fixed
- Added mixed-agent selection checks, finite artwork inputs, keyboard and text fallbacks.
- Check explicit reviewer roles first. Generic helpers can carry a clear role name or a review task. This covers Lizard fan-out.
### Economy sweep — cuts
- One full validator runs both plugin suites. Use the individual commands during development.
### Auto-decisions
- Keep the drawing isolated from text and runtime file access (principle 3).
- Use the existing plug-in UI and user-selected artwork (principle 4).
### Open taste decisions
Use the pixel crew and Deskling reference.
### User Challenges
None.
### Reviewer delta grades & disagreements
The independent grade was unavailable. The economy pass proposed dropping HUD's Lizard signal. Keep it because the main loop itself can be the reviewer and has no ATC subagent row.

### Phase 2 review
The checks above cover reader cost, stale results, shortcut conflicts and local rollback. Reuse the host's idempotent pane open and existing timers. No new transport, mode selector or third plugin.

### Phase 3 review
The requested compact layout follows the existing palette and keyboard model. Check the widget without presses, keep untrusted text outside the art, and preserve the reader and account settings. Reuse the current animation clock. Keep all review local.

### Phase 4 review
A renamed command alone leaves two installation names and confusing settings. A private, offline build step can reuse real animation without giving hooks access to local files. Keep the source portable, limit clips and validate every frame. Verify the migration before disabling the active build. No changes to the reader or model budget.

### Phase 5 review
Choose the authored clips for fidelity, pre-render them locally to keep the runtime small and use text cells on a denied image. Guard against stale callbacks, hidden timers, empty frame lists, additional model work and invalidating the user's key bindings. No new configuration or terminal changes.

### Phase 6 review
Use existing role detection so names, agent types, assignments and successful skill calls agree across views. Top priority stays with questions and approvals. Do not retain review state after an agent finishes. Keep controls attached to their own agents and use only fixed art in the animation. Check the default tmux path locally.

### Phase 7 review
Use original artwork at every size and keep all inputs in the checkout. Verify frame bounds, source licences, text fallback, elapsed timing, review handoff, the plugin version and settings. Test the exact publication tree. Publish only that tree from a clean parent.
