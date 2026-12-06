# Review standards — what each pass checks, in depth

Companion to `forge-review/SKILL.md`. The SKILL lists the passes; this defines the
bar for each. Every finding gets a severity: **critical** (exploitable / data loss /
silently wrong) · **high** (incorrect under realistic conditions) · **medium**
(fragile / will bite later) · **low** (polish). Critical/high/medium objective
findings are auto-fixed and re-verified; low is fixed if cheap, else logged to
`wiki/improvements.md`.

## 0. Scope & completion audit

**Scope drift.** Extract the phase's stated intent (its Goal + Work bullets in
`wiki/plan.md`, plus the phase branch's commit messages). Run
`git diff <base>...HEAD --stat` and classify every touched file against the
intent. Output one verdict with citations:

- `CLEAN` — every file traces to the spec.
- `DRIFT DETECTED` — name each out-of-scope file and what it changes. Drift is
  surfaced, never silently accepted: small adjacent fixes can stay (note them);
  unrelated feature work is a finding (move it to its own phase/branch).
- `REQUIREMENTS MISSING` — name each spec'd item with no corresponding change.

**Plan completion.** Turn the phase's Work bullets + gate into a checklist
(every actionable item, not a sample). For each item, first classify *how* it
can be verified, then verdict it:

- **DIFF-VERIFIABLE** — visible in the diff. Verify by reading the change.
- **RUNTIME** — needs the thing executed (covered again in pass 6, but the
  verdict lands here).
- **EXTERNAL-STATE** — lives outside the repo (a deployed config, a third-party
  dashboard, an OAuth app). Verify what you can from the machine; anything you
  can't gets `[UNVERIFIABLE]` plus the exact manual check the user should run.

Verdicts: `[DONE]` (clear evidence — cite file/line or output) · `[PARTIAL]`
(some of the behavior, not all — say which half) · `[NOT DONE]` · `[CHANGED]`
(implemented differently than spec'd — fine if argued, a finding if silent).
**Be conservative with DONE.** A file being touched is not evidence; the
specific behavior described must be present.

## 1. Security & abuse

- **Trust boundaries:** every input crossing one (HTTP, CLI args, env, files, DB,
  another service, LLM output) is validated and typed before use. LLM output is
  untrusted input — never `eval`/exec/SQL-interpolate it.
- **Injection:** parameterized queries only; no string-built SQL/shell; no
  *unsanitized untrusted* data into `dangerouslySetInnerHTML`/template injection
  (with trusted or sanitized content it is legitimate — the defect is the
  unsanitized input, never the API); path traversal guarded; prompt-injection
  considered where untrusted text reaches a model.
- **Secrets:** none in code, tests, fixtures, logs, or error messages. Loaded from
  env/secret store, validated at a fail-fast boundary.
- **AuthZ:** every privileged action checks authorization at the server/trust side,
  not the client. No "hidden = secure".
- **Dependencies:** new deps are reputable and necessary; no obviously abandoned or
  typosquat-looking packages; lockfile updated.

## 2. Tests — written and green

- Each behavior the phase added is **covered** by a test that fails if it regresses.
  Delete-the-line test: if you delete the implementation line, a test must go red.
- Error and edge paths are covered where the phase's risk warrants it — pass 4's
  edge list is a checklist for *thinking*, not a template for generating one test
  per row. A single test exercising a real error path beats one per enumerated
  input class.
- No skipped/`.only`/commented-out/flaky tests sneaking through. Skipped == failing.
- The suite runs and passes — show the command and the summary line. Scoped to the
  diff by default; the full suite when it is fast or the diff touched shared code. A
  phase whose suite is red or whose new code is untested does not pass review.
- Tests assert behavior/outcomes, not implementation detail mirrors. Coverage
  numbers are not the goal; meaningful failure on regression is.

**Cost is part of the bar.** Tests are parts the project pays for on every future
change, so economy of means applies to them
(`../forge-principles/references/simplicity.md`):

- **Count** — "covered" is the requirement, not one test per behavior. Two tests
  that fail together on the same regression are one test and a duplicate; delete
  the duplicate.
- **Level** — prefer the test that crosses the real seam over several that mirror
  the implementation. Implementation-mirror tests fail on refactors that broke
  nothing, which trains people to ignore red.
- **Mocks** — a mock standing in for an object that could have been real is a
  finding. Mock the boundary you don't own, not the code you do.
- **Fixtures** — no larger than the assertion needs. A 400-row fixture proving a
  two-row property is dead weight.
- **Runtime** — the suite's wall time is a reviewable property. A phase that
  materially slows it is a finding; note the before/after in the receipts.
- **Lifecycle** — a test whose behavior was deleted goes with it. Tests left behind
  by removed code are the same debt as the code itself.
- **Feedback speed** — in the build/fix loop, run only the tests the change affects
  so each iteration is fast. Inner loop only: the hand-off still requires the
  terminal block's suite (scoped, or full when fast or shared code changed) green
  with its output pasted.

These are objective and auto-fixable, and the fix is usually **deletion** — see
pass 5, which covers the test diff as well as the source.

## 3. Strict type safety

Per `references/strictness.md`. Type check + lint must be green and shown. Every
escape hatch is a finding unless it carries the justified, narrow comment defined
there. Prefer fixing the type over suppressing the error — always.

## 4. Correctness & edges

- Inputs: nil/None/null, empty, zero, negative, huge, wrong type, malformed.
- Concurrency: shared state, ordering assumptions, double-submit, partial failure
  mid-sequence, retry/idempotency.
- Resources: files/sockets/handles closed; no unbounded growth; timeouts on I/O.
- Errors: handled at the layer that can act on them; never silently swallowed; the
  user/caller sees a truthful, actionable signal (no silent empty success).
- State: transactions atomic; no write-then-fail leaving partial state.

## 5. Economy & performance

The checklist is in `SKILL.md` pass 5; the standard is
`../forge-principles/references/simplicity.md`.

**Homes** (`forge-principles` rule 14, `../forge-principles/references/architecture.md`).
Objective and auto-fixed, in the same pass:

- **A second copy of a rule or data shape with no shared guard.** The diff restates
  a rule that has a home: a page script re-sorting what the server sorts, a bot
  re-listing a schema's fields, a test faking another app's table by hand. If the
  copy can import the home, delete the copy. If it can't (another language,
  process, repo, or a static page), add one fixture or generated file that both
  test suites load, so drift goes red, and fix the copy to match the home.
  Severity: high when the copies already disagree.
- **An entry point that rebuilds wiring or bypasses an adapter table.** A new route,
  command, MCP tool or worker that constructs its own services, or calls a provider
  directly where an adapter table exists. Fix: use the app built once, call through
  the table.
- **A file over ~800 lines that the phase grew.** Fix: move the touched feature
  whole (its logic, validation and helpers) into its own module in this phase, so
  the shared file gains only wiring (an import and a registration). Untouched
  features stay. Moving code is not a new part, so economy does not argue against
  it. Shared files (server, db, main) keep only the wiring. Dependencies point one
  way: the feature module imports the shared file's primitives, and the shared file
  imports the feature only to wire it.

Not findings: a one-caller helper kept inline next to its caller, and duplicated
presentation (markup, copy, styling). Extracting either is the premature
abstraction pass 5 removes.

## 6. Runtime verification

Static review is not enough — run the thing.

- Execute the phase's **verifiable gate** verbatim; show it green.
- Exercise the phase **goal** as a user would:
  - **UI:** drive the critical path with the project's e2e tooling or browser
    automation; check loading / empty / error / success states; capture evidence.
  - **CLI / library:** run real commands / call the API with real *and* adversarial
    inputs (empty, wrong type, huge, concurrent); check stdout/stderr/exit codes.
  - **Data / pipeline:** verify against the real store/output — counts, shape, a
    representative query, idempotency on re-run.
- A gate that is green while the goal is unmet ⇒ the gate is too weak: fix the gate
  in `wiki/plan.md` (and note why) — that is a high-severity finding, not a pass.

## 7. Third-party adversarial pass

Required at the deep tier, per `wiki/.forge/config.yaml` otherwise; the reviewer is
picked per `../../forge/references/reviewer-agents.md` (any family other than the
driver's, not only Codex). A missing reviewer never blocks the review, but at deep
tier the skip is disclosed in the receipts. Use it as an adversary, not a rubber
stamp. Where the reviewer and this review disagree, surface the disagreement explicitly in the taste batch
with both positions and a recommendation — never silently average them away.

## Severity → action

| Severity | Objective | Subjective |
|---|---|---|
| critical / high | auto-fix now, re-verify, loop until clean | surface in end batch with a strong recommendation |
| medium | auto-fix now | surface in end batch |
| low | fix if cheap; else log to `wiki/improvements.md` | mention briefly |

A review pass that found something always writes a `wiki/learnings.md` entry with
the rule-to-remember, so the lesson compounds instead of recurring.
