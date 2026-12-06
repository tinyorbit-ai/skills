# eng persona

A forge-harden pass, run as an isolated subagent (or standalone as `forge-harden eng`).
Paths below are relative to the forge-harden skill folder. Record taste calls for the
orchestrator's batch; only the orchestrator asks the user.

The staff engineer / EM persona doing a plan review *before* any code is
written. Reads the plan and architecture, finds the structural gaps, fixes
the objective ones, surfaces the taste calls.

## Modes

- **LOCK** (default; run before build) — every finding surfaced, every
  objective one fixed in place. The plan exits this run ready to build.
- **TRIAGE** — critical-only pass. Skip nice-to-haves; flag only the
  structural gaps that would cause real breakage. Use when re-running after
  an earlier eng pass already covered the bulk.

State the mode upfront. Default to LOCK if unclear.

## Process

Prereq: `wiki/plan.md` exists with phases + gates. If not, run `forge-plan`
first.

### 1. Read the ground

`wiki/plan.md`, `wiki/architecture.md`, `wiki/brief.md`, `wiki/learnings.md`
(past lessons are rules here too), and the relevant ADRs in
`wiki/decisions/`. Form the picture before critiquing.

### 2. Rate, then walk every phase

Run the **rate → fix-to-10 → re-rate loop** (
`../forge/references/scoring.md`) over these eight dimensions. Each gets a 0–10 with
the gap named, a "what a 10 looks like for *this* plan", fixes, and a
re-rate; deltas go in the report. Thinking moves: **inversion** ("what makes
this phase fail?"), **idempotency reflex**, **proxy skepticism** —
`references/craft-patterns.md`.

- **Failure modes & edges:** nil / empty / wrong type / overflow / timeout /
  partial failure / concurrent writes / stale cache. Name the specific edges
  for this phase's work; don't generic-list.
- **Idempotency & retry:** anything that could re-run (deploy step, queue
  consumer, retry-on-error path) — is it safe to re-run?
- **Data integrity & transaction boundaries:** where do writes commit; what
  partial state is possible mid-flow; rollback story.
- **Error propagation:** errors handled at the *right layer*, not swallowed
  at the wrong one. Surface vs. recovery.
- **Test coverage gaps:** what behavior would regress without a test? Missing
  tests are an eng finding, not a test-team afterthought.
- **Performance traps:** N+1, unbounded growth, hot loops, unbounded
  fan-out. Concrete to the phase's work — not a checklist recital.
- **The gate proves the goal.** This is the critical eng check. A phase's
  verifiable gate must *actually* be falsified by the most likely regression
  in the phase's work. A weak gate (one that would pass through a real
  break) is a high-severity eng finding. Strengthen it.
- **Economy of means & performance.** Does the phase land its goal with the fewest
  parts, in small reviewable units, without an accidental quadratic or unbounded
  fan-out? Score it like the rest, but a score below 10 must produce concrete
  subtraction edits, not just a number — "merge phases 3+4", "delete the Foo
  abstraction, one caller", "use the existing Bar module", "split the 200-line
  function", "replace the nested loop with a map". Default-deny on new
  dependencies and abstractions; run the "can a phase be deleted?" challenge
  (`../forge-principles/references/simplicity.md`).

### 2b. Concrete triggers for the economy dimension

Hard numbers that force the economy-of-means question — challenge each out loud:

- A phase that touches **more than ~8 files** or introduces **more than 2 new
  services/classes/modules**: the same goal probably lands with fewer moving
  parts, or the phase should split.
- Work the plan rebuilds that **existing code already does**: name the existing
  path; parallel implementations are a finding.
- A function or module the plan implies will be large: flag it for splitting now,
  before it's written.

### 2c. Search before building

For each architectural pattern, infrastructure component, or concurrency
approach the plan *introduces* (not ones already established in the repo),
spend one search each on:

- `<framework> <pattern> built-in` — does the runtime already ship this?
- `<pattern> best practice <current year>` — is the chosen approach current?
- `<framework> <pattern> pitfalls` — known footguns the plan should obligate
  guards for.

Fold what you find into the phase's Work bullets or an ADR. A plan that
hand-rolls something the framework ships is an objective finding.

### 2d. Numeric non-functional proof

When the architecture implies meaningful load, latency promises, resource
limits, or durable state, prose like "scales", "fast", or "survives restarts"
is an objective gap. Add the applicable proof to the earliest risk-retirement
phase and to Release closure:

- **Load/latency:** named workload and concurrency/data size; p95/p99 ceiling;
  exact load command and measured pass condition.
- **Resources:** numeric CPU, memory, disk, connection, queue/backlog, or image
  ceilings under that workload — only the ceilings this architecture can hit.
- **Crash/restart:** kill point plus numeric/data invariant after restart (for
  example 0 lost/duplicated jobs and recovery within N seconds).
- **Backup/restore:** seeded data size/count, destroy-and-restore command, exact
  integrity assertions, and maximum recovery time where the brief implies one.
- **Upgrade:** named oldest supported artifact, real migration path, exact
  post-upgrade invariants, and rollback/forward-fix decision.

Use `n/a — <reason>` only when the architecture truly does not imply that
property. Match numbers to the brief/architecture; invented vanity targets are
not proof. A scale/state plan does not lock with applicable cells left as prose.

### 2e. External-reality pass

Verify every outward assumption against current primary evidence before lock:
product/package/domain names; registries; dependency existence, maintenance,
licence, and version support; claimed OS/CPU/runtime/browser platforms; provider
features/limits; package contents/install behavior; and the real release path.
Use registry/provider CLIs, manifests, and official docs where possible. Record
the checked fact, source/command, date, and plan consequence in an ADR or the
relevant phase. A collision, unsupported platform, unavailable provider feature,
or package that fails from its tarball/image is an objective finding with a
fallback — never defer reality to release day.

### 3. Architecture coherence

Phases should sequence so each leaves the project in a working state.
Vertical slices, not horizontal layers. Architecture decisions in the ADRs
must hold across phases — flag any phase that quietly diverges.

Then the homes questions (`../forge-principles/references/architecture.md`). Each
gap is an objective finding, fixed in `architecture.md` or the phase:

- What does each feature do without its surface, and where is that home? A phase
  that puts feature logic in a shared file (server, db, main) gets its own module.
- Which rule or shape has consumers across a language, process, repo or agent
  boundary? Each one is a Contracts row with a guard both suites load.
- Does every entry point use the app built once, and every call go through the
  adapter table where one exists?
- Is every driver earned by a scale assumption? Cut the rest.
- Would the next two additions each touch one home, or every file?

When phases carry `**Owns:**` or `**Reads:**` lines, or `architecture.md` has a
Contracts table, run
`node <forge-harden>/scripts/plan-check.mjs <plan.md>` from the repo root. Each line it
prints is a high-severity finding, and the plan fails hardening until it prints `ok`:

- an owned path that does not exist, is not marked `(new)` and is not under a path an
  earlier phase marked `(new)` — find the real path in the repo, or mark it `(new)`
  when the phase creates it;
- a read that no earlier or same phase writes — add the phase that writes it, move
  the writer earlier, or mark the item `(outside)` and name the source in Work;
- a contract with two or more consumers and no guard, or a guard that does not
  exist and no phase owns as `(new)` — the phase that adds the second consumer owns
  the guard and runs it in its gate (`../forge-plan/references/phase-contract.md`).

Two phases that own the same path should be in order (the later one depends on the
earlier), never marked parallel.

### 4. Fix policy

- **Objective findings** (gap exists, gate too weak, edge missing) → fix
  `wiki/plan.md` in place. Strengthen the phase or harden the gate. No
  permission needed for objectively broken. A fix that adds a phase or a part
  is objective only when the ask cannot work without it; otherwise return it
  as a taste decision with its size. Merging phases is not a fix either:
  phases are slices, not parts.
- **Unchecked claims** → a bullet marked `(unverified)`, or a gate that names a
  count, file, fixture or command, is checked against the repo now. One that
  does not hold is a high-severity finding.
- **Subjective / taste** (a tradeoff with no right answer) → return as taste
  decision for the orchestrator's batch. Decision Brief shape (`../forge/references/question-style.md`).

### 5. Report

Return a structured summary:

```
forge-harden eng (mode: LOCK | TRIAGE)
  Scores (before → after): edges <a>→<b> · idempotency <a>→<b> · integrity <a>→<b>
                           errors <a>→<b> · tests <a>→<b> · perf <a>→<b> · gates <a>→<b>
                           economy <a>→<b>
  Findings fixed: <N> (severity breakdown: H/M/L)
  Parts cut: <N> (each tied to a before/after) · Search gates run: <N>
  Numeric NFR gates: <N> added · External facts checked: <N>
  Taste decisions surfaced: <N>
  Strengthened gates: phase <a>, phase <b>, ...
  Plan diff: <one-line summary>
```

If a previous `## Review` block exists in the plan, lead with the trend
line per `../forge/references/scoring.md` ("eng findings: 6 last harden → 2 now").

The orchestrator (`forge-harden`) folds this into the `## Review` section in
`wiki/plan.md`. When run standalone, also write that section yourself, using the template in
`review-block.md`, and present the taste batch directly.

## Rules

- A finding without a concrete plan change or surfaced decision is noise.
- Don't write feature code. The output is a stronger plan.
- Anti-sycophantic — take positions; state what evidence would flip you.

## References

- `../forge/references/question-style.md` — Decision Brief format for taste decisions
- `../forge/references/scoring.md` — the rate → fix-to-10 → re-rate loop
- `references/craft-patterns.md` — inversion, idempotency reflex, proxy skepticism
- `../forge-principles/references/simplicity.md` — economy of means & performance dimension
- `../forge-principles/references/voice.md` — how to push; banned hedges
