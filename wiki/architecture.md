# Pixel crew

## Components & boundaries
HUD owns agent identity, controls, questions, reader, jobs, the command and pane visibility. The reader gets only the existing main-turn inputs. Agent tool trails stay in agent state. The standalone painter takes only those finite choices. It isolates the art from the engine and keeps tool text out of SVG.

## Data flow
```
/hud → one pane, one visibility flag → band when closed
agent + tool events → agent tree ─┐
turn + reader + questions → board ┴→ crew → attention → selection → context
                                    pixel grid → Raster / SVG
```

## Compact view
The same state drives a short summary or the detailed view. The host placement and body size choose the layout. Widgets only show the summary. The portrait occupies six columns and two terminal rows. Desktop uses SVG. Both select separate scenes for idle, typing, agent work and attention. The terminal switches the existing portrait timer between the two grid sizes and stops the banner when compact. Inline and small panes use the existing More action to reveal the board. The folded list chooses up to three active agents and keeps their original shortcuts. See [[decisions/0003-compact-clawd]].

## The central bet
The unobstructed face and job props distinguish roles at terminal resolution. A miniature replaces the strip when space is short. Revisit the density if reviewers cannot be spotted in a mixed crew.

## Scale assumptions
At 10× the crew, bound the art and keep the list. At 100× the existing agent history cap and scrolling are the limits. No new history, per-agent timers or calls to models.

## Parts list
- HUD role and activity mapping makes reviewers recognisable.
- HUD maps its existing state to the captain's reactions.
- A grid painter and two encodings keep the supplied portrait legible on both surfaces.
- One entry point owns the pane, auto-open and hotkeys. The existing per-turn reader runs only when enabled. See [[decisions/0002-unified-crew]].


## Bundled animation

The offline compiler in `mods/prepare-hud.mjs` renders the 15 timelines from `mods/hud-art.mjs`. The output is a PNG sheet and a JSON frame index for artists, a marketplace icon and a generated TypeScript module for Claude Code. The compiler samples the resting pose for the full terminal silhouette. The module contains individual PNGs and SVGs with a discrete CSS timeline. It retains one copy of each unique frame per clip. The generator rejects a clip exceeding the host SVG limit.

The nine compact states use the same art as the full crew. Six other poses belong to individual agents. All artwork comes from the checkout. Runtime hooks need neither the sheet nor filesystem access. See [[decisions/0007-orbit]].

## Compact scene playback
```
role + pose + live agent count → compact scene
  desktop → SVG and discrete CSS
  terminal → Image → swap denied → animated Raster
  text-only terminal → animated Raster
```

Every scene uses a fixed 48 × 32 grid so gestures keep the same scale. The 15 Hz timeline uses frame indices. A first swap checks image support. Subsequent swaps skip holds and wait for the previous call to finish. A scene change cancels pending ticks. Late replies have to match the current playback object. One glance ends at rest unless motion is set to `always`. With motion off the terminal uses static cells. See [[decisions/0005-terminal-scenes]].

## Compact reviewer
The full crew already resolves roles from explicit agent metadata, assignments and review skills. The compact header follows a selected busy agent first, then a busy reviewer and then the first remaining busy agent. Main-session review skills can also trigger Lizard. Questions and approvals override the portrait. Ended and idle agents stay out of the decision.

The full pane and the compact header share one Lizard drawing and palette. The packer moves the lens and adds a blink to the existing SVG and PNG pipelines. Text terminals use four distinct poses over the same 2.4 seconds. No extra clock, reader calls or persistent state. See [[decisions/0006-compact-lizard]].
