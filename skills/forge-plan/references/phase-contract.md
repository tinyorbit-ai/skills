# Phase contract

Read this file in full during forge-plan step 4.

## Order by evidence, not feature breadth

Phase 1 is the thinnest end-to-end workflow that runs — never scaffolding. Make
it expose the highest-risk material bet when that can stay thin. After that,
order phases by risk retired per unit of work: falsify the highest-impact,
least-certain bet before adding feature breadth that depends on it. Mark phases
parallel only when neither consumes the other's evidence. Each phase is a
self-contained vertical slice, small enough for one branch, that leaves the
project working. Phases are not parts. Economy trims what the software carries,
not the plan's slices: a small build still opens with the thinnest slice that
runs and adds the rest in a later phase.

For every material bet, add this exact block under `## Risk contracts`:

```markdown
### Risk — <bet name>
**Hypothesis:** <specific claim that must be true>
**Falsification gate:** <command/experiment + observable result that disproves it>
**Fallback:** <simpler viable path if falsified>
**Trigger:** <numeric or observable condition that activates the fallback>
**Last cheap decision phase:** Phase <N> — <why later reversal becomes expensive>
```

Schedule the falsification gate no later than the named phase. A fallback without
a trigger is wishful thinking; a gate that can only confirm the hypothesis is not
falsification. Phase order must retire the highest-impact/lowest-confidence bet
before breadth that depends on it.

## Exact phase block

Use `## Phase N — <title>` exactly — the evals and router machine-read it.

```markdown
## Phase N — <title>
**Branch:** `phase/<n>-<slug>`
**Goal:** <observable end state>
**Risks retired:** <links/names from Risk contracts, or none>
**Verifiable gate:** <exact command/check and expected output>
**Design:** none | follow DESIGN.md | explore | locked via [[decisions/NNNN-…]]
**Owns:** `<exact/file/path>`, `<path/it/creates>` (new), … (optional)
**Reads:** `<shared data>`, `<data from outside>` (outside), … | none (optional)
**Writes:** `<shared data>`, … | none (optional)
**QA:** browser | xcode | none (optional)
**Work:** <bullets>
**Decisions:** <linked ADRs>
```

The `Design:` value is exactly one form above, never prose. `explore` routes to
forge-design-explore; `none` means no UI.

`Owns`, `Reads`, `Writes` and `QA` are optional; fill them in a project plan
(`wiki/projects/<slug>/plan.md`), where a factory splits each phase into its own ticket
and reads them. `Owns` is the exact paths the phase changes, each one checked in the
repo (never guessed); a file the phase creates is marked `(new)`, once, in the first
phase that makes it; later phases own it, or files under it, unmarked. `Reads` and `Writes`
are the shared data it uses: a field, table or API shape, spelled the same everywhere
it appears in the plan; data that comes from outside the plan is marked `(outside)`.
`QA` is the tools QA needs. List items in backticks, separated by commas.

The phase that adds a second consumer of a contract (`architecture.md` Contracts
table) puts the contract's guard in its gate: both suites load the shared fixture or
generated file, and the gate runs both. When the phase creates the guard, list it
under `Owns` as `(new)`, in a root plan too. `forge-harden` checks that every guard
exists or is owned that way.

The gate must assert the Goal's own observable — name the command and the expected
output that only this phase's work can produce. `typecheck && lint && test` runs at
review and ship on every phase anyway; it proves hygiene, **never the goal, so it is
never sufficient as the gate**.

```
Bad  (proves hygiene, not the phase):
  Goal: users can dedupe a folder from the CLI
  Gate: typecheck && lint && test

Good (proves the goal, observably):
  Goal: users can dedupe a folder from the CLI
  Gate: `dedupe ./fixtures/dupes` exits 0 and prints "reclaimed 312 MB";
        `dedupe ./fixtures/clean` prints "nothing to do"
```

Self-check before locking each phase: *if this gate passed while the goal were
false, what would catch it?* Rewrite when the answer is nothing. A precisely
described manual check with an observable result is valid; "it works" or "looks
right" is not. Match rigor to the project (a prototype's gate can be "the script
runs and prints X"), but the goal-anchor rule holds at every level.

Check what a phase cites as you write it. A gate or Work bullet that names a count, a
file, a fixture, a script or a command is checked against the repo first: run the
count, list the file, confirm the script exists or name the phase that creates it.
Mark what you could not check `(unverified)` at the bullet. A threshold with no
source ("more than 1%") is not a trigger; say where the number comes from, or make
measuring it the phase.

Every behavior introduced by Goal, gate, or Work must trace to a brief clause or a
linked ADR — and the trace goes **at the bullet that introduces it**, not elsewhere
in the wiki. A config knob listed only in `architecture.md`'s table is untraced.

These are the ones that hide, because a competent implementer adds them without
noticing they were never asked for:

- **Derived defaults** — "status defaults to `want`", "date defaults to today".
  The brief naming the *field* is not the brief naming its *default*.
- **Validation and rejection rules** — "a future date is rejected". Tracing the
  happy path does not trace the rule that refuses input.
- **Paired affordances** — a sign-out link because there's a login, an edit
  because there's a create, a delete because there's a list. The pair feels
  implied; the brief still has to ask for it.
- **Gate-support surfaces** — a `--print-today` debug flag added so a gate can be
  checked. Shipping a surface to test yourself is still shipping a surface.
- **Config knobs and env vars** — each one is a decision with alternatives.

Each needs a brief clause quoted at the bullet, or a one-line ADR. Writing the ADR
is cheap and it makes the user the owner of the choice; guessing on their behalf is
what this rule exists to stop. If neither is worth doing, the behavior isn't worth
building — cut it.

## Human evidence gate

When the brief says real use is unknown / unwatched, attach an explicit
`**Human evidence gate:**` to the phase that first delivers the smallest useful
workflow. Require observed use by the named person/group, the task they attempt,
the evidence captured, and a go/change/stop decision. This gate runs after the
workflow exists and blocks every billing, scale, or polish phase. Do not replace
it with design review, automated tests, analytics, or the builder's opinion. The
task is the brief's smallest useful version, not a later, larger one.

Do not plan the phases it blocks: they get no `## Phase` block, not even a
provisional one. What real use shows will change them, and detail
written before it is guesswork that every later review then hardens. Give each one
line in the plan header (`**Parked until the evidence decision:** …`) and in
`wiki/improvements.md`; they are planned as the next project once the decision is
`go` (`../forge/references/projects.md`). `Release closure` still closes what this
plan itself ships, with every item in its list named as proved work or
`n/a — <reason>`; a smaller plan does not shorten the list.

## Release closure

Proportional to what the build actually reaches. When nothing leaves the machine —
one user, run from a clone, nothing published, no deploy — close it in a single
line and stop:

```
Release closure: n/a — local, single-user, no release path
```

Do **not** enumerate the items below to mark them `n/a` one by one; nine `n/a`
bullets on a weekend script is ceremony, and filling those slots with invented
packaging, telemetry, or runbook work is worse. Judge by reach, not by ambition.

Otherwise — a published package, a deploy, a hosted service, a second user — the
final phase is explicitly titled `Release closure`, and its Work and gate cover
every item below as proved work or `n/a — <reason>`:

- security and authz; abuse controls; secret scanning;
- backup/restore and upgrade (for stateful builds);
- observability and actionable alerts;
- packaging plus supported-platform/provider matrix;
- operator/user runbooks;
- a release smoke from the exact shipped artifact/path.

The release smoke must install/deploy the packaged artifact through the real
release path and exercise the smallest useful workflow. A source-tree test is
not a release smoke.
