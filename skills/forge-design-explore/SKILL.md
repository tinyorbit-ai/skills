---
name: forge-design-explore
description: Generates 3-4 rendered design variants for a named UI surface before it is built, collects taste feedback on a served board, and locks the choice as an ADR. Use when a forge plan marks a phase Design explore, or when asked to "explore designs" or "show me variants" for a screen.
---

# forge-design-explore

The divergent design step — multiple shapes for the *same* UI intent so the
user picks before code commits to one. Sister to `forge-harden`'s design pass
(convergent — finds issues in a chosen shape) and `forge-polish` (runtime QA).

## When to run

- **Standalone.** Most common. Invoke when staring at a phase that says
  "build the UI for X" and you don't yet know the shape.
- **Suggested.** `forge-plan` recommends this at hand-off when a phase's UI shape
  is genuinely open (and `forge-harden`'s design pass may flag it during hardening) — the
  brief's "How it should feel" is firm but the layout isn't settled yet.

If the brief / plan already fixes the shape (e.g. "follow DESIGN.md
exactly"), say so and exit — exploration would be re-litigation.

## Process

### 1. Frame the surface

Identify the one specific surface to explore — a screen, a flow, an
interaction. If the request is "explore the design" generically, ask
(plain `AskUserQuestion`) which surface. Don't explore everything at once.

Read `wiki/brief.md` (especially "How it should feel"), `wiki/plan.md`'s
relevant phase, any `DESIGN.md` or design ADRs (see `forge-design-system`),
and the taste profile at `wiki/.forge/taste.md` if it exists — bias the
variant set toward the user's approved record, avoid resurrecting rejected
shapes, and **flag** conflicts out loud ("your record leans dense; this
brief asks for airy") rather than silently obeying either side. With a project, the
brief and plan are in `wiki/projects/<slug>/` (`../forge/references/projects.md`);
`DESIGN.md`, taste and ADRs stay shared.

### 2. Generate 3–4 variants

Each variant is a *different shape for the same intent*. Vary one
high-impact axis per variant — visual language, interaction model,
density, hierarchy. Don't just restyle the same layout.

Before presenting, run the checks in `../forge/references/anti-slop.md`:
a variant that hits any blacklist pattern is **regenerated, not shown** — the
user never picks from slop. Then the **differentiation check**: if two
variants share the same layout skeleton, they are one variant — regenerate
the duplicate on a genuinely different axis.

For each variant, produce:

- **Name** — one or two words that capture the shape (`compact-table`,
  `card-grid`, `terminal-first`, `chat-stream`).
- **Mockup** — for any visual surface, **rendered HTML on the served feedback
  board is mandatory** (`../forge/references/design-feedback-board.md`): it
  renders the variants, takes per-variant feedback, copies it back. Structure/
  layout is up to you (a ready template exists). ASCII is legitimate **only when
  the surface itself is a terminal UI** — "no browser reachable" is never a
  reason: the *user* opens the served board; the agent doesn't need a browser.
  Real layout, real text — no lorem ipsum, no "[chart here]" placeholders.
- **What it optimizes for** — one sentence tying back to the brief's
  "How it should feel".
- **What it costs** — concrete tradeoffs in craft terms (effort,
  responsive complexity, accessibility implications, future
  extensibility), never market terms.
- **What the first runnable version looks like** — one sentence on the
  thinnest possible implementation of this variant.

### 3. Present the variants

**If the loupe MCP is available** (Loupe, the local Mac design app; shotgun steps
in the `loupe` skill's shotgun reference), run the variants as a Loupe round
instead of the served board:

1. `start_shotgun({ question, subject, kind: "screen", device | width/height, variants: [{ name, axis }] })` — one variant per shape, laid out on a "Shotgun" page.
2. Fill each variant with real content, one section per `write_html`, `review_checkpoint` after each.
3. `ask_pick({ roundId })` opens the owner's Pick bar; tell them where the round is, with your recommendation.
4. `get_pick({ roundId, waitMs: 240000 })` (headless: once, no wait): `none` → new round on a different axis; `open` → say again where the round is and end your turn (call `get_pick` first next turn), or with no one there the headless path in step 4; `picked` → step 4, where `lock_pick` writes the DESIGN.md line.

Never pick for the owner; the pick is their click in the app. When the loupe MCP
doesn't answer (headless Linux worker, no app), use the board below.

**Default — an HTML file with a feedback system.** Write the variants to
`wiki/.forge/explore-<surface>.html` (a project's go to
`wiki/projects/<slug>/design/explore-<surface>.html`) and open it (generate-and-open
contract in `../forge/references/design-feedback-board.md`): it must render the variants, take feedback
per variant, and copy it back out — the exact layout is up to you (a ready
template exists if you want it). Lead with your recommendation and *why* —
anti-sycophantic; take a position. The user reacts per variant and pastes their
feedback back; fold objective fixes in and, if they want changes before choosing,
iterate.

**Terminal-UI path — `AskUserQuestion`** in the **Decision Brief** shape (`../forge/references/question-style.md`), each variant an option with the ASCII
mockup in the `preview` field. Only for surfaces that are themselves terminal/CLI
UIs — never a shortcut for a visual surface.

Three or four variants max. If five, you haven't picked a clear axis.

### 4. Lock the choice

Once the user picks (if the board feedback didn't make the choice unambiguous,
confirm it with one quick `AskUserQuestion`):

- Write an ADR (`wiki/decisions/NNNN-design-<surface>.md`) — Context ·
  Decision · Why · Alternatives considered (the *other* variants, in
  brief) · Consequences. Link from `wiki/index.md`.
- In `wiki/plan.md`, set the phase's marker line to
  `**Design:** locked via [[decisions/NNNN-design-<surface>]]` and name the chosen
  variant in its Work bullets. `forge` and `../forge/scripts/status.mjs` parse this exact line;
  while it still says `explore`, the build loop waits.
- If the project has a `DESIGN.md`, append a one-line entry pointing at
  the new ADR. With a Loupe round, `lock_pick({ roundId, adr: "<the ADR's path>" })`
  writes that line instead.
- Append to the taste profile (`wiki/.forge/taste.md`, format per `../forge/references/wiki.md`): the approved variant's axis values, and
  any variant the user *rejected with a reason* — rejections steer future
  explorations as much as approvals.

With no one to pick (headless), don't lock: leave the marker as `explore`, keep the
board, and end `blocked` with your recommended variant in `notes`. Taste is the
user's call.

### 5. Hand off

Recommend: continue with `forge-plan` if the exploration unblocked
planning, `forge-build` if the plan is ready and this was the missing
piece, or `forge` to resume the pipeline. End with the result line from
`../forge/references/headless.md` (`gate` is `n/a`).

## Rules

- Exploration is divergent — never replay the same layout in three colors.
  Each variant must shape the *interaction* differently.
- Concrete mockups, no placeholders.
- No market / conversion / "users prefer" framing.
- "I don't like any of them, let's try a different axis" is a fully valid
  answer — restart with a new axis, don't push the user to a forced pick.
- Stay in plan time — never write feature code from this skill. The choice
  becomes a plan input, not an implementation.

## References

- `../forge/references/design-feedback-board.md` — the interactive board (default presentation) + generate-and-open contract
- `../forge/references/anti-slop.md` — generation-time blacklist + differentiation check
- `../forge/references/question-style.md` — Decision Brief format (the terminal-UI path)
