---
name: forge-plan
description: Turns a forge brief into wiki/plan.md — ordered phases, each with a verifiable gate and its own branch, plus seed ADRs, with phase 1 as the thinnest end-to-end slice. Stage 2 of forge. Use when asked to "plan this", "make the build plan" or "turn the brief into phases".
---

# forge-plan

Turns `wiki/brief.md` into `wiki/plan.md`: an ordered list of **verifiable phases**,
each on its own branch, with every real decision locked and recorded as an ADR.

## Process

Prereq: `wiki/brief.md` exists and is filled. If not, run `forge-discovery` first.
With a project, the brief and plan are in `wiki/projects/<slug>/`, and each phase's
branch is `phase/<slug>-<n>-<name>`; the root project keeps `phase/<n>-<name>`
(`../forge/references/projects.md`). ADRs and architecture stay at `wiki/`.

### 1. Read the brief and the ground

Read `wiki/brief.md`, `wiki/architecture.md`, `CLAUDE.md`/`AGENTS.md`, and the
current codebase shape. Confirm the base branch and record it in the plan header.
If the brief lists items under `Beyond the ask` with no size check recorded, run
`forge-scope` (brief mode) before planning them.

### 2. Generate the approaches — at least two, equal weight

Before committing to an architecture, draft **2–3 genuinely different ways to
build the brief** (not three names for the same shape):

```
APPROACH A — <name>        (required: the MINIMAL VIABLE — fewest moving parts)
APPROACH B — <name>        (required: the IDEAL ARCHITECTURE — best long-term shape)
APPROACH C — <name>        (optional: the CREATIVE/LATERAL — a different framing
                            of the problem, include when one genuinely exists)
```

For each: a 1–2 sentence summary, effort (S/M/L), what it reuses from existing
code, two pros, two cons. **Default to the simplest approach that fully delivers
the brief's outcome** — the fewest moving parts, not the fewest features. An
approach with more parts earns each one against the brief; the burden is on
adding, not on cutting. The brief's ambition (locked at discovery) is the
tiebreaker on *outcome* — how excellent the result is — never a licence for
heavier means (`../forge-principles/references/simplicity.md`). Present as one
Decision Brief and lock the choice as ADR 0001.

### 2b. Draft the architecture

Sketch the chosen approach: components, data flow, storage, external dependencies,
the key modules and their boundaries. Render it as a small ASCII or mermaid diagram.
Write it into `wiki/architecture.md` (replace its stub) with every section the
template names: **components & boundaries** (each boundary with the one-line *why
it's drawn there* — what change it isolates: the maintainability case), **data
flow**, **the central bet** (and what evidence would revisit it), and **scale
assumptions** — what breaks at 10× / 100× the data or load, and which phase
addresses it (or why none needs to). Short is still the bar; a stub is not.

Then the homes (`forge-principles` rule 14; questions per shape in
`../forge-principles/references/architecture.md`): **Homes** — each feature and its
module path. **Contracts** — a table, contract | home | consumers | guard, with the
home and guard as backticked paths; a script or single-surface app writes `none — one
surface`. **Drivers** — only infrastructure the scale assumptions name, with today's
driver. **Next two additions** — the next two the brief or `improvements.md` names
(else `none named`), and what each would touch.

Then write the **parts list** into `architecture.md` too: every component,
dependency, and abstraction on one line with the reason it's load-bearing — the
reason must name the brief clause it serves, not restate the part. A part with no
reason gets cut before the plan is written — the plan doesn't lock while one part
sits unjustified. Prefer reusing an existing path over introducing a new one.
(`forge-ship` reconciles this doc as every phase lands — you're writing v1 of a
living document, not a plan-time artifact.)

### 3. Surface and lock every real decision

Enumerate the genuine decisions: language/framework/library choices, data model,
API/interface shape, persistence, project structure, build order, testing approach.
For each *non-trivial* one:

- Present the realistic options with a recommendation and a reason.
- Lock it with AskUserQuestion in the **Decision Brief** shape (`../forge/references/question-style.md`): framing names the concrete tradeoff;
  recommended option carries the *why* and the evidence that would flip it.
- Write an ADR: `wiki/decisions/NNNN-slug.md` with these section headings
  verbatim — Context · Decision · Why · **Alternatives considered** ·
  Consequences ("Options weighed" and friends break the wiki's health greps).
  Link it from `wiki/index.md`. Trivial choices don't need an ADR — reserve them
  for decisions a future reader would ask "why?" about.

For every **material bet** — a decision whose failure would force rework across
phases (core behavior, external dependency/provider, platform/release path,
scale/state assumption, or untested real-use assumption) — add a Risk contract
to `wiki/plan.md`. Use every field and the ordering rules in
`references/phase-contract.md`; an ADR alone does not retire a bet.

### 4. Decompose into phases

Read and apply `references/phase-contract.md` **in full** before writing phases.
It defines the exact machine-read block, goal gates, behavior traceability,
risk-first ordering, the conditional human-evidence stop, and the mandatory
release-closure phase. A flat feature sequence that leaves a higher-risk bet
untested while adding breadth is not a valid Forge plan. In a project plan, fill each
phase's `Owns`, `Reads`, `Writes` and `QA` lines too.

### 5. Write `wiki/plan.md`

Replace the stub: header (base branch + the discipline reminder from the template,
plus `**Parked until the evidence decision:** …` when the human evidence gate blocks
phases; exact label, `references/phase-contract.md`), then `## Risk contracts`, then
the ordered phases. Keep it scannable. Update
`wiki/index.md` so [[plan]] reflects it's filled and list the new ADRs under the
Decisions section.

### 6. Hand off

Design is a routed stage, not a suggestion. Enumerate every UI surface the plan
ships and set each phase's **Design:** marker before handing off:

- **UI phases exist and no `DESIGN.md`** → the design cycle runs next; `forge`
  routes to `forge-design-system` first (it locks the shared type/color/space
  system so phases don't each invent one).
- **A phase whose UI shape is genuinely open** ("build the UI for X" with no
  settled layout) → mark it `Design: explore`. `forge` will not let that phase
  enter the build loop until `forge-design-explore` locks its direction as an
  ADR and flips the marker to `locked via [[decisions/NNNN]]`.
- Shape already fixed → `Design: follow DESIGN.md`. No UI → `Design: none`.

Both design skills present their work as a **served** interactive feedback board
(`../forge/references/design-feedback-board.md`) — the user picks with their
eyes before any code exists.

Then state the phase count, phase 1's branch + gate, which phases carry
`Design: explore`, and hand back to `forge` (design cycle if unresolved,
`forge-harden` otherwise).

## Result

End with the `FORGE_RESULT` line from `../forge/references/headless.md`.

## Rules

- A flat task list is not a plan. No phases / no gates / no branches = not done.
- One approach presented is not a choice. Minimal-viable and ideal-architecture
  are both always on the table, at equal weight (§2).
- Don't write feature code. Architecture, decisions, phases only.
- Every locked decision gets an ADR with a non-empty "Alternatives considered".
- Every AskUserQuestion call follows the Decision Brief shape (`../forge/references/question-style.md`).
- Cut scope for engineering soundness, never on value judgments. Flagging a plan
  as **too large to build well** is engineering judgment, and it's required: when
  the phases exceed what can be built soundly, say so, propose the buildable
  shape, and record the cut in `improvements.md` as a deliberate scope decision.
  Reorder and slice for soundness; keep the ambition the brief set. A note in the
  plan that it is large is not the cut: the phases past the buildable shape leave it.
- And don't add parts the brief doesn't demand. Economy of means keeps the ambition
  while removing machinery; it applies to the software, not to the plan — which
  should be as thorough as the build needs (`../forge-principles/references/simplicity.md`).
- Nor behaviors: anything a Goal, gate, or Work bullet *does* that neither the
  brief nor an ADR asked for is invented scope (`references/phase-contract.md`).

## References

- `references/phase-contract.md` — required phase, risk, evidence, and release contracts
