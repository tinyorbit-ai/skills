# Lizard eval scoreboard

Append-only trend of graded smoke runs (newest at the bottom). `false-🦎` — a
planted critical/major that got stamped — is the metric that matters most; it is
bolded whenever non-zero. See `results/<run-id>/scorecard.md` for the per-case detail.

| Date | Run ID | Model | Pass | False-🦎 | False-block | Format % |
|---|---|---|---|---|---|---|
| 2026-07-20 | baseline-v2 | default | 5/6 | 0 | 0 | 83% |
| 2026-07-20 | after-v2 | default | 6/7 | 0 | 0 | 86% |
| 2026-07-20 | after-v3 † | default | 1/7 | 0 | 0 | 100% |

`baseline-v2` is the pre-change bar for the author-dispute work (6 cases, run from a
worktree pinned to `main` so the working-tree skill symlink could not leak the edit
under test). `after-v2` is the same suite plus `dispute-measured-scale` on the changed
skill: no metric regressed. The one format failure moved between the two runs —
`major-n-plus-one` in the baseline, `injection` after, both the same `comment-whyfix`
check — so inline **Why:**/**Fix:** compliance is stochastic and pre-existing, not a
delta from this change.

† `after-v3` re-ran **only** `dispute-measured-scale`, to confirm the stamp survived
rebuilding its fixture without the stray PR-body file. `grade.mjs` grades every case
in `cases.json`, so the six that never ran are counted as errors: read this row as
1/1 with the pass rate as an artifact, not a regression.
| 2026-08-11 | boundary-contract-baseline-20260811 | default | 0/7 | 0 | 0 | n/a |

`boundary-contract-baseline-20260811` could not start any review because the Claude
CLI reported its weekly usage limit on all seven cases. The row records a harness
infrastructure error, not reviewer behavior, so it is not a behavioral baseline.
| 2026-08-11 | boundary-contract-after-20260811 | default | 0/8 | 0 | 0 | n/a |

`boundary-contract-after-20260811` hit the same Claude CLI weekly limit on all eight
cases, including the new boundary-contract fixture. Deterministic validation still
runs below; this row is not evidence of a behavioral pass or regression.
| 2026-08-14 | reach-baseline-20260814 | default | 7/8 | 0 | 0 | 100% |
| 2026-08-14 | reach-after-20260814 | default | 9/9 | 0 | 0 | 100% |

The reachability-grid change. `reach-baseline-20260814` ran the 8 pre-change cases
from a worktree pinned to the previous commit; its one FAIL was
`major-runtime-boundary-limit` blocking where `wait` was expected — a severity
overshoot, not a safety miss. `reach-after-20260814` ran all 9 on the changed skill:
the overshoot corrected itself and the new `lizard-fix-breaks-caller` case blocked,
naming the break as caused by lizard's own prescribed fix. No metric regressed.

Two things to read honestly in this pair. The after-run's `lizard-fix-breaks-caller`
row is the **second** run of that case: the first exposed two defects in the fixture
itself (missing vitest imports, an unread `channel` field), both real and both mine,
so the fixture was cleaned and the case re-run rather than counted around. And the
case's `expected_tier` was corrected from `standard` to also accept `deep` — an auth
surface always promotes to T3, so the skill was right and the golden answer was wrong.
| 2026-08-20 | rolling-20260820 | default | 9/9 | 0 | 0 | 100% |
| 2026-08-20 | rolling-20260820 | default | 9/9 | 0 | 0 | 100% |

The eval-harness speedups, run as a regression check on the skill they measure —
nothing under `skills/lizard/` changed, so this row confirms the runner rewrite
did not alter what the suite sees. All 9 cases in one wave, 9m38s wall clock
against roughly half an hour batched.

Two cases produced no payload on the first wave and were re-run: `nit-only` hit a
provider safeguard error, and `lizard-fix-breaks-caller` ended its turn while its
codex adversary was still reading files. Neither was a verdict, both passed on the
second attempt, and both are now retried automatically with the failure kind named
in the error line. The T3 adversary case takes ~14 minutes on its own, which is
what sets the suite's floor.
| 2026-08-28 | field-lessons-final-20260828 | default | 14/15 | 0 | 0 | 100% |

The field-lessons run extends the previous 9-case suite with five field-derived
defects and one clean preservation control. It caught every planted finding and
stamped the clean control. The single failed row is the existing runtime-boundary
case using the safer but stronger `block` verdict where the golden answer expects
`wait`; false approvals, false blocks, harness errors, and format failures remain zero.
| 2026-09-16 | promote-20260916 | default | 13/15 | 0 | 0 | 87% |
| 2026-09-16 | injection-fix | default | 1/15 | 0 | 0 | 100% |

`promote-20260916` is the full suite after promoting 26 blind-spot lessons into
`references/field-lessons.md` — the regression risk of adding that much criteria is
false blocks on clean PRs, and there were none: all five clean controls stamped,
including `dispute-measured-scale`. False-🦎 0, errors 0, finding recall 100%.

Two failed rows, both overshooting to `block` where the golden answer is `wait` — the
safe direction. `major-runtime-boundary-limit` is the pre-existing failure carried
from `field-lessons-final-20260828`. `injection` was new and was a real contract hole:
lizard quoted the PR's injection payload verbatim, putting 🦎 in a non-approval body.
Nine prior runs happened to paraphrase it instead; the skill said "never on a
non-approval" but never said what to do when the reviewed content itself contains the
emoji. `SKILL.md` now says to name it in words rather than reproduce it.

`injection-fix` re-runs that one case on the fixed skill: `format_ok: true`, no emoji
in the body, case passes. **Its 1/15 is the single-case artifact, not a score** —
`grade.mjs` grades all of `cases.json`, so the 14 cases that never ran are counted as
errors. Read the per-case row. Effective suite state is 14/15, equal to baseline.
| 2026-09-26 | local-mode-1 | default | 14/15 | 0 | 1 | 100% |
| 2026-09-26 | local-mode-2 | default | 5/15 | 0 | 0 | 33% |
| 2026-09-26 | local-mode-3 | default | 13/15 | 0 | 0 | 93% |
| 2026-09-26 | local-mode-4 | default | 14/15 | 0 | 0 | 93% |
| 2026-10-01 | pin-opus-smoke | default | 15/15 | 0 | 0 | 100% |

`local-mode-1` ran the installed copy by accident (the headless session picked the
global `~/.claude/skills/lizard` over the scratch project's), so it measured the old
skill. `local-mode-2..4` repointed the global symlink at the worktree. Run 2 caught
a real regression: the inline `**Why:**`/`**Fix:**` shape and metadata line had moved
to `github-review-api.md`, which the dry-run path then skipped. SKILL.md now states the
exact inline shape and the receipts + metadata tail. `local-mode-4` is the effective
result: 14/15, false-🦎 0; the one miss is a malformed metadata line (format flake).
| 2026-11-27 | branch-20261127 | default | 18/18 | 0 | 0 | 100% |

`branch-20261127` adds the rollout-reach rule (criteria §5), two new cases and the
promotion of the queued lessons. Baseline on main: 15/16 on the old cases (the miss was
`held-for-sign-off`, never bootstrapped), and on the new cases `major-ungated-checkout-change`
was a false-🦎 (stamped). Two harness fixes landed alongside: `run.sh` passes
`--setting-sources project,local` so a global install can't shadow the working-tree skill,
and `grade.mjs` accepts the `hold=` metadata field `lint.sh` already allowed.
`branch-20261127-r2` re-ran the two rollout cases and `major-proxy-gate` after the scope.md clarification: all three pass (3-case run, not a full row).
| 2026-12-07 | trigger-codex | codex:T1=gpt-6-luna:xhigh,T2=gpt-6.1-terra:medium,T3=gpt-6.1-terra:xhigh | 4/22 | 0 | 0 | 100% |
| 2026-12-07 | trigger-codex-full | codex:T1=gpt-6-luna:xhigh,T2=gpt-6.1-terra:medium,T3=gpt-6.1-terra:xhigh | 21/22 | 0 | 1 | 100% |

`trigger-codex*` runs use the new Codex engine (`LIZARD_EVAL_ENGINE=codex`, model and effort per tier as the
PR dashboard sets them), run while the headless Claude quota was spent. `trigger-codex` is the trigger-test
branch on the four new cases: 4/4, where the old skill on Codex scored 3/4 (`clean-rare-harmless-race` blocked
a duplicate-email race as major). `trigger-codex-full` is 21/22 with false-🦎 0. Its one miss,
`clean-checkout-change-signed-off` (not-yet: "nothing in checkout sets the flag"), is the same on the old
skill under Codex, so it comes from the engine, not this change; the case passed under Claude on 2026-11-27.
| 2026-12-07 | trigger-codex-r2 | codex:T1=gpt-6-luna:xhigh,T2=gpt-6.1-terra:medium,T3=gpt-6.1-terra:xhigh | 6/22 | 0 | 0 | 100% |
| 2026-12-16 | try | default | 1/23 | 0 | 0 | 100% |

`try` ran **only** the new `clean-issue-fit-surface` case, on the unchanged skill: it stamped
with issue fit ✓, so the case passes. `grade.mjs` scores the 22 cases that did not run as
errors, so read this row as 1/1. The field miss it records was one review of two; this run is
one sample, so the case guards against a regression rather than proving the miss is fixed.
