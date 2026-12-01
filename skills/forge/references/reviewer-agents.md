# Adversarial reviewer — the abstraction

`forge-harden` and `forge-review` both call out to a *third-party agent* for an
independent adversarial pass. This is the single source of truth for which
agent gets picked, how it's invoked, and what envelope is sent.

The forge driver (the agent reading these skills) and the adversarial reviewer
(the headless second voice) are deliberately decoupled — you can drive from
Claude and review with Codex, drive from Codex and review with Antigravity, etc.

## Supported reviewers

| Agent | CLI | Headless invocation | Notes |
|---|---|---|---|
| Codex (OpenAI) | `codex` | `codex exec -s read-only --skip-git-repo-check "<prompt>"` | forge's original reviewer |
| Antigravity (Google) | `agy` | `agy --mode plan --sandbox --model gemini-4-neon-high --print-timeout 5m --add-dir "<artifact-dir>" -p "<prompt>"` | Name a Google model from `agy models`; agy also offers Claude |
| Claude (Anthropic) | `claude` | `claude -p --permission-mode plan --model claude-opus-5-5 "<prompt>"` | Different family when Codex or Antigravity's Google model drives |

The reviewer reads; it never writes. Every invocation carries its read-only flag
(`-s read-only`, `--mode plan`, `--permission-mode plan`). Never drop it to
get past an error; a reviewer that can't run read-only is a skipped pass.

**Antigravity CLI** supports headless reviews through `agy -p`. Use version 1.3.0
or later for the flags above. `--mode plan` is what keeps it read-only: in the
default mode `agy -p` edits files when asked. In plan mode it may answer with an
implementation plan instead of a review, so for `agy` append to the envelope:
*"Open the artifact with your file viewing tool and run no shell commands. This is
a review question, not a task: do not write an implementation plan and make no
changes. Your final message is the findings themselves, as plain text."*
`--add-dir` lets it open the artifact outside the repo; a shell read is denied in
headless mode and `agy` then exits 0 with empty output, which the check below
already treats as a skipped pass.
The `--model` value must be an id that `agy models` lists on that machine; if it
is rejected, pick the current top Google model from that list. The retired `gemini` executable is never used.
Existing `reviewer: gemini` / `FORGE_REVIEWER=gemini` values are aliases for
`antigravity`; resolve them to `agy` before probing or invoking a reviewer.

## Selection — in order

1. **Explicit per-project config.** If `wiki/.forge/config.yaml` exists with
   `reviewer: <name>`, use that exactly. If `reviewer: none`, skip the
   independent pass entirely and state so in the report.
2. **Environment override.** If `FORGE_REVIEWER` is set, use its value.
3. **Auto-probe (default).** `command -v` in this order: `codex` → `agy` →
   `claude`. Pick the first installed CLI whose model family differs from the one
   driving this run (Claude driving → codex or Antigravity's Google model; Codex driving → Antigravity or
   claude). An adversary from the driver's own family shares its blind spots.
4. **None found.** State "no reviewer available — pass skipped" and continue.
   Do not block.

Always state which reviewer was selected and why before invoking it.

## Prompt envelope (verbatim)

Both `forge-harden` and `forge-review` send the same shape. Only the CLI shell
changes between agents.

```
You are an adversarial reviewer. Be concrete. Comment only on the artifact's
soundness.

Find:
1. The weakest assumption.
2. The most likely failure / missed case.
3. The check / test / gate that would PASS through a real regression.

Then list every finding with a severity (high/med/low) and a one-line proposed
fix. No hedging. If nothing material is wrong, say so; that is a valid result.
Flag anything the artifact adds that the ask below did not call for.

<<<
[artifact contents pasted here]
>>>
```

- For `forge-harden`: artifact = the **before → after diff** of `wiki/plan.md` +
  `wiki/architecture.md` across the persona passes, plus each persona's claimed
  score deltas, plus the brief's `The ask`. Append to the envelope: *"For each
  claimed score delta, grade it — upheld or rejected, one line why."* The reviewer
  validates that fixes earned their deltas; it doesn't just re-read the final plan.
- For `forge-review`: artifact = the phase diff (`git diff <base>...HEAD`) plus
  the phase spec from `wiki/plan.md`, which is the ask for that review.

## Artifact passing — file, never inline

Real artifacts (diffs, plans) carry backticks, `$`, quotes, and long lines that
break double-quoted shell interpolation silently. Never paste an artifact into
the prompt string. Contract:

```
ART=$(mktemp "${TMPDIR:-/tmp}/forge-artifact.XXXXXX")   # Xs last, or macOS keeps them literal
git diff <base>...HEAD > "$ART"          # or cat the plan diff into it
codex exec -s read-only --skip-git-repo-check "<envelope text> — the artifact is
the file $ART; read it before answering."
```

(Same shape for `agy --mode plan --sandbox --model gemini-4-neon-high --print-timeout 5m --add-dir "$(dirname "$ART")" -p` / `claude -p --permission-mode plan --model claude-opus-5-5`;
all three can read a file by path.)
After the call, **verify: exit code 0 AND non-empty output.** Anything else is a
*skipped* pass — report it as skipped, never as clean.

## Per-project configuration

`wiki/.forge/config.yaml` (optional, all fields optional):

```yaml
# forge per-project configuration.
# See: forge/references/reviewer-agents.md
reviewer: auto    # auto | codex | antigravity | claude | none (gemini is a legacy alias)
```

`forge-init` scaffolds this file (with `reviewer: auto`) alongside
`wiki/.forge/taste.md`. On projects initialized before that, create it by hand
with `mkdir -p wiki/.forge`.

## Driver swap (informational)

Any agent that can read `SKILL.md` files can drive forge — the skills are
plain markdown. To drive forge from a non-Claude agent:

- **Codex CLI:** install via `npx skills add tinyorbit-ai/skills --skill forge`;
  invoke `forge` as a skill from Codex.
- **Antigravity CLI / IDE:** install the skills folder into `.agents/skills/`; Antigravity
  surfaces `SKILL.md` files as agent skills natively.

When forge is driven by a non-Claude agent, the reviewer abstraction above
still applies — the independent reviewer is whatever `wiki/.forge/config.yaml`
(or auto-probe) picks. Useful pairings:

- Driver Claude · Reviewer Codex (forge's original default)
- Driver Antigravity (Google model) · Reviewer Codex
- Driver Codex · Reviewer Antigravity (Google model) or Claude
- Driver Antigravity · Reviewer Codex / Claude, chosen by the active model family

The driver writes the wiki, takes positions, runs `AskUserQuestion`. The
reviewer's job is unchanged regardless of who's driving: read the artifact,
list the weakest assumption and the most likely missed failure, no hedging.
