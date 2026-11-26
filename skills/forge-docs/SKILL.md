---
name: forge-docs
description: Docs drift check (Diataxis) for a forge phase — compares the phase diff with the docs, fixes concrete drift and flags missing coverage, on the phase branch before it lands. Run by forge-ship when a documented surface changed. Use when asked "what docs need updating" or for "doc drift".
---

# forge-docs

Closes the gap between what shipped and what the docs claim. Runs on the
phase branch before it lands (or any time on demand). Diataxis-aware so it knows which
docs surface a given change belongs in.

## When it runs

- **Auto:** `forge-ship` invokes this after writing the build-log entry
  if the phase diff touched a documented surface (README, `docs/`,
  `--help` text, exported API surface, OpenAPI spec, etc.).
- **Standalone:** invoke any time on demand. Scoped to "since last
  build-log entry" by default; broader on explicit request.

If the project has no docs and no doc directory, say so and exit — generating
docs from scratch is out of scope for this drift check.

## Diataxis quadrants (the lens)

Every doc piece belongs in exactly one quadrant. forge-docs uses these to
route changes to the right place.

| Quadrant | What it is | Where it usually lives |
|---|---|---|
| **Tutorial** | Learning-oriented, "here's your first hour" | `docs/tutorial/`, `getting-started.md`, top of README |
| **How-to** | Task-oriented, "here's how to do X" | `docs/how-to/`, recipe folders |
| **Reference** | Information-oriented, exact API/CLI signatures | `docs/reference/`, generated docs, `--help` |
| **Explanation** | Understanding-oriented, "here's why" | `docs/explanation/`, ADRs, architecture docs |

## Process

### 1. Build the coverage map

Scan the project's doc surface (README, `docs/`, `--help` output if
applicable, any `*.md` outside `wiki/` and `node_modules/`). Classify
each piece by Diataxis quadrant. Note what's missing entirely.

### 2. Cross-reference the diff

`git diff <base>...HEAD` on the phase branch, before `forge-ship` squashes it (or the
user-named range when run standalone).

For each changed surface, decide:

- **Concrete drift** — a doc names a command, flag, signature, env var,
  or file path that changed. The doc is now wrong.
- **Structural gap** — the change introduced a new feature with no docs
  presence at all in the right quadrant. (A new CLI command with no
  `--help` entry; a new public API with no reference page.)
- **No-op** — the change was internal; docs unaffected.

### 3. Fix policy

- **Concrete drift → fix automatically.** Update the command, signature,
  env var, path. Show the diff per file in the report. Don't ask
  permission to fix something objectively wrong.
- **Structural gap → surface as taste decision.** Which quadrant should
  the new feature land in? Often more than one (tutorial + reference).
  Decision Brief shape (`../forge/references/question-style.md`).
  The user picks; you write the stub in the chosen location.
- **Doc that no longer makes sense (covered feature deleted)** → fix
  automatically (remove or mark deprecated).

### 4. Update `wiki/` cross-links

- If an ADR was the source of the change, link the doc page to the ADR.
- If a learning was the source ("we changed the flag name because of a
  past bug"), link the learning.
- Update `wiki/index.md` if any new docs file was added. With a project, read its
  plan and build log from `wiki/projects/<slug>/` (`../forge/references/projects.md`).

### 5. Report

```
forge-docs
  Diff scope: <range>
  Concrete drift fixed: <N>   (files: <list>)
  Structural gaps surfaced: <N>
  Quadrant coverage map: T:<n> H:<n> R:<n> E:<n>
  wiki cross-links added: <N>
```

Tell the user every file changed, in the same turn.

## Result

End with the `FORGE_RESULT` line from `../forge/references/headless.md`.

## Rules

- Auto-fix concrete drift; surface only structural taste calls.
- Diataxis quadrant is mandatory for any new doc stub — never write a
  doc page without naming its quadrant.
- Never invent content for a feature you don't fully understand from the
  diff. If the diff is unclear, ask (Decision Brief); with no one to ask, flag the gap
  instead of writing it. Don't hallucinate.
- Docs serve the developer, not SEO or marketing.
- Stay on the current branch (the phase branch when forge-ship calls it); never commit
  on base and never push.

## References

- `../forge/references/question-style.md` — Decision Brief format
- Diataxis framework: https://diataxis.fr — for the quadrant lens
