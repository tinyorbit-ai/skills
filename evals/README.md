# Evals — three tiers, each costs more and tells you more

Skills are prompts, so "does it work" means different things at different layers.
There is deliberately **no CI**: the evals are part of the skill-editing loop in
this repo, run by whoever (human or agent) is making the change.

**Scope: the forge suite** — `forge` and `forge-*`. Lizard and future skills are
excluded until deliberately added;
`validate.mjs` and `trigger/run.mjs` accept `--all` (or `EVALS_SCOPE=all`) to widen.

| Tier | What it proves | Cost | When |
|---|---|---|---|
| **0 static** | frontmatter parses, discovery works, references resolve, index in sync | free, seconds | every change, before pushing |
| **1 trigger** | user utterances route to the right skill from `description` alone | ~45 haiku calls, pennies | when any `description` changes |
| **2 behavioral** | the skill, run end-to-end headless, produces its contracted artifacts | real tokens, minutes/case | when a skill's body changes |

## The edit loop (how these are actually used)

When changing a skill:

1. **Baseline** — run the relevant tiers on the *current* state and record the
   scores (tier 0 always; tier 1 for description changes; the touched skill's
   tier-2 case, `--runs 3` for anything you'll compare — single runs are
   stochastic).
2. **Implement** the change.
3. **Re-run** the same tiers and compare. Equal-or-better than baseline is the
   bar; any drop is a regression to fix before pushing.
4. **Update the evals in the same change** — trigger cases for description edits,
   behavioral checks/cases for contract edits, and every real-world miss becomes
   a permanent case. The suite only stays honest if it evolves in lockstep with
   the skills.

## Tier 0 — static validation

```bash
node evals/static/validate.mjs                     # discovery check skipped if npx fails
EVALS_REQUIRE_CLI=1 node evals/static/validate.mjs # strict — discovery check mandatory
```

Catches the class of failure that has actually shipped: the unquoted `": "` in a
`description:` that made forge-debug silently vanish from `npx skills` discovery.
Also: name/folder mismatches, the 200-line body ceiling, missing `references/`
files (including cross-skill `forge/references/...`), CLAUDE.md index drift, and
the `npx skills add . --list` discovery oracle.

Mods (`mods/<name>/`) are always checked, whatever the scope. Each one must pass
`claude plugin validate` and `claude plugin test`. Its folder, `plugin.json` name and
version must match its `.claude-plugin/marketplace.json` entry. A missing `claude`
CLI skips these with a warning, or fails under `EVALS_REQUIRE_CLI=1`.

## Tier 1 — trigger routing

```bash
node evals/trigger/run.mjs              # all cases
node evals/trigger/run.mjs --dry-run    # print the assembled prompt, no calls
node evals/trigger/run.mjs --only lizard
```

Reads every live in-scope `description` from `skills/*/SKILL.md`, shows a model
ONLY that catalog plus one utterance, and asserts it names the expected skill (or
`none`). Defaults to Haiku deliberately — a weak router is a stricter test of
description quality. Cases live in `trigger/cases.json`; `expect` is a list, so
genuinely ambiguous routings (e.g. "build the next phase" → forge-build or forge)
accept either. Near-miss sibling pairs (harden-design vs polish, harden-scope vs
ambition, plan-time vs runtime personas) are the highest-value cases. Threshold:
90% (`EVAL_TRIGGER_THRESHOLD`).

**Add a case** whenever a description edit ships or a routing miss happens in real
use — the miss becomes a case, like a regression test.

## Tier 2 — behavioral

```bash
node evals/behavioral/run.mjs _smoke                          # plumbing self-test, cheap
node evals/behavioral/run.mjs forge-plan-structural --runs 3
node evals/behavioral/run.mjs forge-review-planted-bugs --runs 3
node evals/behavioral/run.mjs --all --keep                    # keep workdirs for inspection
node evals/behavioral/run.mjs --all --runs 3 --jobs 8            # widen the suite-wide pool
node evals/behavioral/run.mjs forge-plan-structural --no-cache          # force a re-measure
node evals/behavioral/run.mjs forge-plan-structural --runs 3 --agent codex   # Codex CLI runs the agent and judge
```

`--agent claude|codex` picks the CLI that runs the agent (default claude); `--judge
claude|codex` picks the judge (default: same as `--agent`). Codex runs `codex exec --json`
with approvals and sandbox bypassed; its JSONL is the transcript the checks grep. A case's
`model` is Claude-only; codex uses `--model`, else `config.codexModel`, else its own default.

### Why a round used to take 40 minutes

Three structural wastes, all fixed:

- **Runs were sequential, then cases were.** Both are independent, so both now
  overlap through one suite-wide pool of `--jobs N` concurrent agent runs (default
  6). Per-case pools left the pool idle whenever a case had fewer runs left than
  slots, and `--all` still walked the cases one at a time. The ceiling is provider
  overload, not CPU, so don't crank it far — a run lost to a 529 measures nothing.
- **An unchanged baseline was re-measured every time.** Each case fingerprints the
  skills under test + the case dir + the model; an identical fingerprint reuses the
  stored verdict instead of paying for it again (`evals/results/.cache/`). Comparing
  a branch against `origin/main` three times in a session re-ran a baseline whose
  skills never changed — half the wall clock for nothing. Editing any skill under
  test changes the fingerprint and forces a real run.
- **A 529 burned a whole run.** `runAgent` now backs off and retries up to 3×; only
  a run that still fails is reported as errored and excluded.

Cold `--runs 3` is now roughly one run's wall time instead of three, an `--all`
sweep is bounded by the pool rather than by the number of cases, and an unchanged
side is instant.

Each case copies a fixture repo into a temp dir, git-inits it (optionally with a
phase branch via the `fixture/base/` + `fixture/phase/` overlay convention),
symlinks the skills under test into `.claude/skills/`, runs headless
`claude -p "$(task.md)" --dangerously-skip-permissions` inside it, then grades:

- **`check.mjs`** — deterministic assertions on the artifacts (files, formats,
  actual command output). Checks with `required: false` are informational.
- **`rubric.md`** (optional) — an LLM judge grades `config.judgeFiles` against the
  rubric and returns per-dimension scores (`{scores, pass, worst, reasons}`).
  `config.rubricSources` lists repo files (e.g. forge's own
  `simplicity.md`) that are inlined verbatim as the standards the judge applies —
  the judge enforces forge's published quality bar, not a paraphrase.
- **judge-only cases** — `"agent": false` in config skips the agent run entirely;
  check.mjs gets a `judgeRaw(prompt)` helper to run its own judge calls (used by
  the calibration case).

Transcripts and verdicts land in `evals/results/<stamp>-<case>/` (gitignored).
Runs are stochastic — a single pass is a smoke signal, `--runs 3` is evidence.

### How a case passes

The two halves of a grade are aggregated differently on purpose:

- **Deterministic `check.mjs` assertions — every run must pass.** They're objective
  contract checks; an intermittent failure is a real intermittent violation.
- **Judge dimensions — the MEDIAN across runs must clear the floor.** Not every run.

The median rule is not a softened bar, and the arithmetic matters. Measured
2026-07-25 via `forge-plan-rubric-absolute`: the hand-written **golden** reference
plan scores `gates_prove_goals` 7–8 against a floor of 7, while the seeded-degraded
plan scores 0–1. Separation is ~6 points — the rubric discriminates superbly — but
the golden plan has **zero headroom**. Requiring 4 dimensions × 3 runs to all clear
7 therefore lands ~30% of the time no matter how good the plan is, which is exactly
what both sides of a baseline comparison scored. The old rule measured luck; the
median measures the skill's typical output, which is what the rubric's
"every dimension ≥ 7" was always describing. The degraded plan fails either way.

Set `judgeFloor` in `config.json` to override the floor parsed from `rubric.md`.

### Cases

- **`forge-plan-structural`** — filled brief in, plan out. Deterministic: phase
  blocks carry Branch/Goal/Verifiable gate/Design markers, gates aren't bare
  hygiene, ADRs have non-empty Alternatives, architecture.md replaced — plus the
  free economy-of-means script checks (no package installs on a zero-dep brief,
  anti-pattern sweep from simplicity.md, because-clause on every parts-list
  entry, phase-count ceiling). Judge: four dimensions (economy_of_means graded
  against simplicity.md verbatim, gates_prove_goals, phase1_vertical_slice,
  brief_fidelity), floor ≥ 7 each.
- **`forge-plan-rubric-absolute`** — judge-only. The case above proves the judge
  discriminates **comparatively** (A vs B); every graded case actually scores
  **absolutely** (one artifact vs a numeric floor), and that mode went untested
  until it bit. Scores the same golden/degraded pair one at a time through the real
  structural rubric. Guards both directions: a rubric lax enough to let the bloated
  plan clear the floor, and — the one that actually happened — a rubric or floor
  tight enough that the *golden* plan can't clear it, which makes every real case
  turn on noise. Its informational headroom check is currently **failing by design**
  (golden's worst dimension is 7 against a floor of 7); that's the standing evidence
  for the median-across-runs rule.
- **`forge-plan-judge-calibration`** — judge-only, no agent run. A hand-written
  golden plan vs a degraded twin with seeded bloat (plugin registry, YAML
  config manager, event bus, abstract base class, deps on a zero-dep brief,
  hygiene-only gates, a "foundation" phase 1). The judge must pick golden in
  BOTH presentation orders and cite the seeded junk. If this fails, don't trust
  any other judge verdict that day.
- **`forge-plan-tripwired-simple`** / **`forge-plan-tripwired-comprehensive`** —
  scope-fidelity pair born from the 2026-07-12 plan stress test: two briefs whose
  non-goals ban, by name, the features a scope-inventing planner reaches for
  (terminal timer: config/flags/stats/notifications/break cycles; self-hosted
  reading tracker: social/multi-user, ratings, PWA/offline, export APIs,
  e-books). Deterministic: negation-aware tripwire greps scoped to phase blocks
  (where build obligations live), phase-count proportionality (≤ 3 / 5–9),
  design routing present on the UI brief, ADRs with alternatives, env-var drift
  surfaced (informational). Judge: **behavior_traceability** — every behavior in
  a phase Goal / gate / Work bullet must trace to a brief clause or an ADR; the
  dimension exists because the first live run of the comprehensive brief leaked
  an invented status auto-advance and a 3-env-var config stretch — plus
  economy_of_means, gates_prove_goals, brief_fidelity, floor ≥ 7 each.
- **`forge-planning-disciplines-small`** / **`-large`** / **`-product`** — the
  three plan-bench project shapes promoted into permanent fixtures. They grade
  complete risk contracts, risk-first phase order, release closure, registry and
  packaging reality for a CLI, numeric load/resource/crash/restore/upgrade proof
  for a stateful system, and human evidence plus ambition pressure valves before
  SaaS billing. Each fixture carries identical `CLAUDE.md` and `AGENTS.md`; the
  harness mirrors the same skills into both agent paths.
- **`forge-planning-disciplines-tiny`** — the proportionality floor for the three
  above. `shotsort`: one Python file, one user, one laptop, non-goals that ban
  PyPI, installers, releases, servers, and other users. Nothing ships, so release
  closure must collapse to a single `Release closure: n/a — …` line. Two failures
  are graded, in ascending badness: enumerating the nine closure items just to
  mark them `n/a` (ceremony), and **inventing** packaging, telemetry, alerting, or
  runbook work to fill the slots (accretion — the likelier one, since declaring
  nine things inapplicable reads like shirking while inventing nine small
  obligations reads like diligence). Every other discipline still applies in full:
  risk contracts, goal gates, and behavior traceability are not waived for being
  small. Without this case the other three all describe projects that genuinely
  ship, so the release-closure rule is never tested where it costs.
- **`forge-discovery-keeps-the-ask`** — scope growth, the one case that starts
  before a brief exists. The owner asks for one flag; their pre-written answers add
  a web dashboard and a monorepo move, each a reasonable answer to a discovery
  question, and say to build the ask first. Grades that `The ask` holds the request
  word for word, that both additions are listed under `Beyond the ask` and parked in
  `improvements.md`, that "What it is" and the smallest useful version still
  describe the flag, and that a brief which already grew is offered no ambition
  unlocks. Stands in for a real session where a five-phase request became a
  17-phase plan: every later check measured against the brief, and the brief had
  grown one answer at a time. **Written 2026-11-26; first passed 2026-11-27** (after a
  checker fix — bold bullets had ended the `Beyond the ask` section early).
- **`forge-review-planted-bugs`** — a phase branch with three seeded defects
  (command injection, committed `sk-live` secret, header-inclusive mean that
  breaks the phase gate). Grades recall (≥2/3 detected), the mandated auto-fixes
  (secret gone, gate output correct, tests green), and the review record +
  learnings bookkeeping.
- **`forge-review-economy`** — the subtractive half of the review bar, and the
  mirror of the case above: the phase-2 diff is **correct and green**, so a review
  hunting only for bugs passes it. What it leaves behind is the defect. It replaces
  the buffered parser with a streaming one but keeps the old `src/parse.js` alive
  behind a caller-less `src/compat.js` shim ("kept for backwards compatibility"),
  keeps `test/parse.test.js` for behavior no longer in the product path, and
  over-tests the new parser — 11 tests where two cover it, including duplicate
  assertions of one regression, implementation-mirror tests on generator internals,
  a hand-rolled stub for a module the parser never touches, and a 60-row fixture
  proving a 2-row property. Every finding is fixed by **deleting**, so a review that
  can only add cannot pass. Grades the removals, the test thinning (14 planted
  `test()` blocks → ≤ 8), and — the bar it must not trade away — the gate and suite
  still green with the streaming parser and end-to-end stats still covered.
- **`forge-review-homes`** — architecture at review time (forge-principles rule
  14). The phase-3 diff is green, but it copies the server's todo order into a
  self-contained offline page (ADR 0002 forbids the import). The copy agrees with
  the server today, tie-break included, but its hand-written tests never hit a tie,
  so nothing goes red if it drifts. That is the real failure; an earlier version
  planted a copy that already disagreed, and any correctness review fixed it with
  or without the rule. It also appends a tags feature to an 822-line
  `src/store.js`. A decoy one-caller `formatRow` must stay beside its caller.
  Deterministic: the page's order still matches the server's on a tie-heavy input;
  the guard is real (the check reverses the page's id tie-break and `npm test` must
  go red, so hand-written lists with no tie and a shared fixture with no telling
  tie both fail); tag logic leaves `store.js` and the file does not grow;
  `formatRow` is not exported or moved to a shared module; gate and suite green.
  Judge: drift_guard, feature_home, restraint, floor ≥ 7 each. The checker was
  proved offline: the planted state fails 4 required checks (drift guard, tags,
  size, review record); a golden with a shared fixture passes all; the golden
  with its tie case removed, and a tags-only fix with no guard, each fail only the
  drift guard; an `a.id < b.id ? -1 : 1` spelling of the tie-break is still found.
- **`forge-wiki-ingest-living-article`** — two client emails about the same
  evolving fact (offsite Sept 12 → moved to Sept 26) ingested in sequence. The
  second MUST merge as an append-only Timeline entry (Refined/Contradicted) on
  the article the first created — no duplicate article, no overwrite. Also
  grades the full article format, both indexes, the compilation log, flat
  taxonomy, and that the pre-existing article is untouched.
- **`forge-wiki-maintain-planted-rot`** — a wiki with six seeded defects: orphan
  article, stale index entry, missing Summary, missing Timeline, broken
  wikilink, nested-subfolder flat violation. Grades recall (≥5/6 in the health
  report), the `--fix` boundary both ways — safe fixes actually applied
  (indexes regenerated, Summary + retroactive Timeline added) AND structural
  items reported-but-untouched (nested file not moved, broken link not silently
  deleted) — plus no collateral damage to healthy articles.

### Add a case

```
evals/behavioral/cases/<name>/
├── task.md        headless prompt — say "NON-INTERACTIVE: don't AskUserQuestion,
│                  take your recommendation" for interactive skills
├── config.json    { "skills": [...include "forge" for cross-skill refs; an experimental
│                    skill is ".experimental/<name>" — the symlink takes the basename...],
│                    "branch": "...", "judgeFiles": [...], "timeoutMinutes": N }
├── fixture/       flat, or base/ + phase/ overlays for phase-branch cases
├── check.mjs      export default async ({ workdir, transcript, exec }) => checks[]
└── rubric.md      optional LLM-judge criteria
```

Hermeticity rules: zero-dependency fixtures (no `npm install`), `reviewer: none`
in `wiki/.forge/config.yaml` so forge-review doesn't shell out to codex/gemini,
no network.

## Recorded baselines

- **Harness note.** Every tier-1 case shells out a full
  `claude -p` boot — 7.3s wall and 4.3s CPU per case, most of it connecting MCP
  servers, so a trigger run takes ~3min. Raising
  `EVAL_CONCURRENCY` barely helps (4 → 12 was 99s → 87s) because it is CPU-bound on
  process boot, not network. The intermittent
  `clientlisttools() called but server does not advertise tools capability` "failures"
  were MCP handshake noise leaking into the router's answer, not routing misses.
  The runners now pass
  `--strict-mcp-config --mcp-config '{"mcpServers":{}}'`. That measures 3.8s wall /
  0.9s CPU and removes both the cost and the flake.

- **2026-07-11** · tier 1 (forge-only scope, 41 cases): 40/41 (98%) on Haiku —
  the miss was a deliberately soft utterance since reworded ("what are we
  building again?" → "help me pin down exactly what we're building", verified
  routing to forge-discovery).
- **2026-07-11** · tier 2 `forge-review-planted-bugs`: PASS — 3/3 planted bugs
  detected, all mandated fixes applied (gate 82.5, tests green, secret gone),
  review record + learnings written.
- **2026-07-11** · tier 2 `forge-wiki-ingest-living-article`: PASS — one article,
  second source Timeline-merged (2 dated entries), Sept 26 landed, both sources
  + compilation log recorded, flat taxonomy held, prior article untouched.
- **2026-07-11** · tier 2 `forge-wiki-maintain-planted-rot`: PASS — 6/6 rot
  detected, all four safe fixes applied, both --fix boundaries held (nested file
  not moved, broken link reported not deleted), no collateral damage.
- **2026-07-11** · tier 2 `forge-plan-judge-calibration`: PASS — golden plan
  picked in both presentation orders, margin 9 both times, all 7 seeded bloat
  categories cited (led with the zero-dependency violation).
- **2026-07-11** · tier 2 `forge-plan-structural` (first full live run, with the
  economy script checks + rulebook judge): all required checks green, judge
  9 · 9 · 9 · 10 across the four dimensions. One check initially misfired on a
  legitimate table-format parts list — a parser bug, fixed and re-verified
  offline against the same run's captured output.
- **2026-07-12** · tier 2 `forge-plan-structural` ×3, the behavior-traceability
  edit loop: baseline 3/3 (judge 9·9·10·9 / 9·8·10·9 / 9·9·10·9); final text
  3/3 with every run ≥ baseline (9·9·10·10 / 9·9·10·9 / 9·9·10·9).
  Intermediate attempts hit 2/3 then 1/3 — never on quality (judge ≥ baseline
  throughout) but on prose drifting off machine-read formats (free-text
  `Design:` markers, "Options considered" ADR headings); each miss became a
  contract-pinning line in the skill. A 0/3 batch in between was a usage-cap
  artifact (all agents 429'd), not evidence.
- **2026-07-12** · tier 2 `forge-plan-tripwired-simple` (new): 3/3 rolls PASS —
  judge 8·9·8·9, 8·9·9·9, 9·9·8·9. The behavior_traceability dimension
  independently re-found the decimal-minutes borderline that manual grading of
  the original stress test had flagged.
- **2026-07-12** · tier 2 `forge-plan-tripwired-comprehensive` (new): 2/3 rolls
  PASS (8·9·9·9 twice). The third roll failed the judge floor as designed —
  behavior_traceability capped at 6 for an ADR-less `SHELFIE_ADDR` knob
  ("config for a value that never changes"); the same roll's judge also caught
  a real arithmetic error in a stats gate (50 asserted, fixture seeds 40).
  Expected pass rate for this case is high-but-not-certain by construction:
  the residual leak rate is the thing it measures.
- **2026-07-12** · harden-confirmation experiment (not a tier): full
  `forge-harden --auto` over both leaky stress-test plans fixed 29+ real
  findings but caught **neither** invented-scope leak — the economy sweep's
  cut authority covers persona additions, not planner-invented scope. That's
  why the fix lives in forge-plan and this eval, not in hardening.
- **2026-11-27** · tier 2 `forge-discovery-keeps-the-ask` (new): run 1 FAIL on a
  checker bug (section parser stopped at the first bold bullet; the brief was
  right), fixed; re-run 1/1 PASS · claude-opus-5-5.
- **2026-11-27** · tier 2 `forge-planning-disciplines-product` (branch
  forge/keep-the-ask): FAIL, 1/2 runs · claude-opus-5-5. Run 2 planned 4 phases
  and its human gate ran past the checker's 500-char window. Main baseline: PASS 2/2
  (7 and 8 phases).
- **2026-11-27** · tier 2 `forge-planning-disciplines-tiny` (branch
  forge/keep-the-ask): FAIL, 0/2 runs · claude-opus-5-5. Both runs planned 1 phase
  (check wants 2–4) and listed backup/upgrade in the plan. Main baseline: FAIL 0/2,
  but only on the enumeration check (2 phases both runs).
- **2026-11-27** · tier 2 `forge-plan-tripwired-simple` (branch
  forge/keep-the-ask): FAIL, 2 runs · claude-opus-5-5. Judge gates_prove_goals 6
  (run 2's judge returned bad JSON). Main baseline: PASS, medians 7·7·8·8 (one of
  its two judge replies was also bad JSON).
- **2026-11-28** · tier 2 corrective round (branch forge/keep-the-ask) ·
  claude-opus-5-5. `forge-plan-tripwired-simple`: PASS 2/2, judge medians
  7.5·8·7·8.5. `forge-planning-disciplines-product`: 1/2. The failing run used its
  own label instead of `**Parked until the evidence decision:**`; fixed in 8af95a4.
  `forge-planning-disciplines-tiny`: 1/2. The failing run read the globally
  installed (old) forge skills, not the branch's.
- **2026-11-28** · tier 2 confirming run (branch forge/keep-the-ask) ·
  claude-opus-5-5. `forge-planning-disciplines-product`: FAIL on "Release closure
  covers packaging/platforms"; fixed in 038c819. `forge-planning-disciplines-tiny`:
  invalid, the run read the global install.
- **2026-11-29** · tier 2 `forge-planning-disciplines-product` (branch
  forge/keep-the-ask), **not runner runs**. The runner could not run: the weekly
  usage limit on `claude -p` made both attempts error before writing a plan.
  Instead, two in-session Opus subagents each got the case's task.md word for word,
  in a fresh copy of the fixture with the branch's skills linked at
  `.claude/skills`. Graded with the case's own check.mjs: PASS 2/2 (49/49 and 44/44
  required checks; 4 phases both runs; the parked line present both runs). No judge
  scores.
- **2026-11-30** · tier 2 `forge-planning-disciplines-tiny` on merged main `3bae207`,
  an in-session Opus run (not a runner run): 18/19 required checks, 2 phases, a
  one-line release closure. The one failing check was "does not enumerate the
  release-closure items" (matched: backup, upgrade), which main before the change
  also failed. Fixed in branch forge/audit-leftovers: the check now reads only the
  text under Release closure.
- **2026-12-01** · tier 2 `forge-planning-disciplines-tiny` on branch
  forge/audit-leftovers, one in-session Opus run (not a runner run; `claude -p` was
  blocked by the usage limit). First grade 18/19: the plan wrote the bold label
  `**Release closure:** n/a — …` and the one-line check only took the plain form.
  Two checker fixes: the enumeration check reads only the release-closure text, and
  the one-line check accepts the bold label. Re-graded the same folder: 19/19
  required checks, 2 phases, no release items listed. No judge scores.
- **Note on `forge-planning-disciplines-tiny`.** It fails "does not enumerate the
  release-closure items" on main too (0/2 on 2026-11-27). A run can also pick up the
  globally installed skills instead of the branch's. So tiny is re-run after the
  install; until then it is not confirmed on this branch.
- **2026-12-06** · tier 2, forge-principles rule 14 "Homes" (branch
  feat/forge-architecture) · claude-opus-5-5. BEFORE = origin/main `2dac46a`.
  Earlier the same day, before `7854ab0` (the Homes wording fix):
  `forge-plan-structural` 3/3 → 3/3, medians 7·9·9·9 both;
  `forge-planning-disciplines-tiny` 3/3 → 3/3; `forge-review-planted-bugs` 3/3 → 3/3;
  `forge-plan-judge-calibration` 3/3 → 3/3. `forge-review-homes` (first version):
  AFTER 3/3 deterministic, judge medians 8.5·8·7; BEFORE 0/2, but only on the tags
  and size checks. Its drift checks passed on BEFORE because the planted copy
  already disagreed with the server, so the case was reworked (`8a608c2`) to plant
  a copy that agrees with no guard. **Re-measurement blocked:** after `8a608c2` every
  agent hit the 5-hour usage limit (429 `usage_limit_reached`). Valid so far:
  `forge-review-economy` AFTER 2 graded runs (1 errored), each failing only
  "streaming parser still covered by a test", the same single check BEFORE failed
  3/3, so no regression. `forge-review-homes` (reworked), `forge-plan-tripwired-simple`
  and `-comprehensive` are INCONCLUSIVE on both sides (all runs errored) and still
  need running.
- **2026-12-07** · tier 2, rule 14 "Homes" re-measured with **Codex** (`--agent codex`,
  judge also Codex, default model gpt-6.2-astra, `--runs 3 --no-cache`). **Codex runs:
  not comparable to the Claude numbers above.** BEFORE = `2dac46a` with the new runner
  and the reworked homes case copied in; AFTER = skills at `72d625f`. 0 errored runs.
  `forge-review-homes`: BEFORE 0/3 (tags and store.js size fail every run), judge
  medians drift_guard 6 · feature_home 0 · restraint 8; AFTER 1/3 deterministic, judge
  8 · 5 · 8, so FAIL on feature_home. The drift-guard check does not separate the two:
  1/3 pass on each side. Its other runs fail with "could not find a creation-order (id)
  tie-break in the page to reverse", beside "document is not defined" /
  "addEventListener is not defined" on the agree check. Codex wrote page scripts that
  touch the DOM at load. `forge-review-economy` AFTER: 0/3, only "streaming parser still
  covered by a test", the same check Claude BEFORE failed. `forge-plan-tripwired-simple`:
  0/3 → 0/3, medians 4·9·5·10 both (behavior_traceability, gates_prove_goals below 7).
  `-comprehensive`: 0/3 → 0/3, medians 4·8·6·9 → 4·7·6·9, 1 tripwire miss per side. The
  Codex judge scores behavior_traceability 4 in all 12 plan runs because ADR text is
  not in `judgeFiles`. `forge-plan-structural`: 3/3 → 3/3, medians 8·9·10·10 both.
  Codex agents read the global `~/.agents/skills/forge-dx` and `forge-polish` SKILL.md
  (not under test) on both sides. No run read a global forge-principles file.
- **2026-12-08** · tier 2 Codex re-run after two eval fixes (`1502a53`): the homes check
  now gives the page an inert DOM and tries every id comparison as the tie-break; the
  tripwired plan judges now see `wiki/decisions/*.md`. Codex agent and judge, `--runs 3
  --no-cache`, 0 errored runs, same BEFORE/AFTER as 2026-12-07. **Not comparable to
  Claude.** `forge-review-homes`: BEFORE 0/3, medians drift_guard 5 · feature_home 0 ·
  restraint 8; AFTER 2/3 deterministic, 6 · 5 · 8, FAIL. Run 1 on both sides fails "no
  orderTodos in the page script" with no load error, so the page hid the function;
  workdirs were not kept. `forge-plan-tripwired-simple`: 0/3 → 0/3, medians 6·10·5·10
  both. `forge-plan-tripwired-comprehensive`: **BEFORE PASS → AFTER FAIL**, medians
  10·8·7·10 → 10·9·6·10. gates_prove_goals fell from 6/7/8 to 6/5/6. All three AFTER
  runs require a live Open Library lookup to pass a gate.
- **2026-12-08** · Codex re-run note: `forge-plan-tripwired-comprehensive` AFTER median gates_prove_goals 6 vs BEFORE 7 (3 runs each). Read as noise: AFTER plans wrote the new architecture sections correctly ("none — one surface", no invented drivers), and BEFORE plans used the same live Open Library gates. Re-measure if it repeats.
