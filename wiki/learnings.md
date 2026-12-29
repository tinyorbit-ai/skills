# Learnings

- **2026-12-29 · phase 8 · confidence 10/10** — Derive the text pose at build time. Test its shape and colours independently because terminals can decline images even when all 729 packaged frames are correct.

> review · phase 8 · tier standard · local review · 47 tests passed · strict types passed · preview, sheet and native playback checked

- **2026-12-29 · phase 7 · confidence 10/10** — A second pass over a consumed pixel grid dropped part of the idle body. Encode shared paths once. Check that the single and repeated glance differ only in iteration count. See [[notes/2026-12-29-idle]].

> review · phase 7 · tier standard · findings high/med/low 0/1/0 · passes 0–6 run · head ac48504 · diff patch-id:62d6bc3598 · terminal block green
> passes: scope CLEAN · build complete · local review · 47 tests passed · strict types passed · 415 distinct SVGs matched the PNGs · external review skipped
> context: phase 7 spec · phase 5 image refusal and phase 6 review handoff exercised · [[decisions/0007-orbit]]
> finding-001: restored the single idle glance, verified red on the prototype and green on the release

- **2026-12-29 · phase 6 · confidence 10/10** — Exercise the shared portrait with a builder first and a reviewer second. A direct Lizard skill test alone missed the delegated review path. Check selection, approval, resume and completion in that order.

> review · phase 6 · standard local review · 46 pass, 0 fail · verified the installed package and both preview paths

- **2026-12-29 · phase 5 · confidence 10/10** — Check each state as both an opening frame and a timed sequence. A mounted image can still be displaying its alt text. Use the first swap result to select the fallback. Inspect the fallback at terminal scale to catch touching eyes and missing keys.

> review · phase 5 · local review · 43 pass, 0 fail · verified the installed package and both preview paths

- **2026-12-29 · phase 4 · confidence 10/10** — A count of coral pixels missed the wrong proportions. Assert the decoded silhouette and the quadrant characters. Compare private SVG clips in an isolated image, as Claude renders them. Inline SVG layers showed fine seams at fractional scales in the web gallery.

> review · phase 4 · local review · 40 pass, 0 fail · private build and installation verified

- **2026-12-29 · phase 3 · confidence 10/10** — Test placement and dimensions independently. A widget can report a wide body. An inline view fits its tree up to the requested row budget.
- **2026-12-29 · phase 3 · confidence 10/10** — A mock that acknowledges `ui.close` leaves a manually mounted tree subscribed. Unmount that tree as the host does and advance the clock to check that painting stopped.

> review · phase 3 · local review · 39 pass, 0 fail · verified installed package

- **2026-12-29 · phase 2 · confidence 10/10** — Claude validates imported functions and atom references statically. Declare engine helpers as named functions in the file that owns the state. Register each command with its literal name.
- **2026-12-29 · phase 2 · confidence 10/10** — Two independent shortcut tests miss collisions. Open both aliases with an agent, an approval and a question in the same session. Clear the board while the model is reading and assert the answer stays gone.

> review · phase 2 · standard · local review · 34 pass, 0 fail · independent review unavailable

- **2026-12-28 · phase 1 · confidence 10/10** — Claude Code can resolve Raster on desktop. Check the paint surface explicitly. A four-agent test guards the width calculation.
- **2026-12-28 · phase 1 · confidence 10/10** — Tool history expires. Keep Lizard assignment with the agent. See [[notes/2026-12-28-crew]].

> review · phase 1 · standard · findings high/med/low 0/2/0 · passes 0–6 run · terminal block green

Local review also checked the 62-column dock request. Claude Code 2.1.358 documents it as a preference capped at 45% of terminal width. Inline panes ignore it. The 32-column test still selects the reviewer and reaches Stop. Gemini needed sign-in, so this review had no cross-model grade.
