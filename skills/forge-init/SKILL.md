---
name: forge-init
description: One-time forge setup — scaffolds wiki/ (brief, plan, architecture, ADRs, knowledge base) and adds the wiki, ADR and branch rules to CLAUDE.md and AGENTS.md. Use when asked to "init forge" or "set up the forge wiki", or before forge-discovery on a fresh repo.
---

# forge-init

Sets up a project so every later decision and incident is captured, and so building
follows the phase/branch discipline. Run once per repo. Idempotent — safe to re-run;
it never clobbers existing content.

## Headless mode

With `--headless`, or when no one can answer (`../forge/references/headless.md`), run
`node scripts/init.mjs --headless` (in this skill's folder) from the repo root and stop there. It does steps 1–4 from
`references/templates.md` with no questions: the missing wiki files, then the rules
block in both `AGENTS.md` and `CLAUDE.md` (a fresh `CLAUDE.md` is `@AGENTS.md` plus the
block). It offers no discovery, prints what it wrote, and ends with the `FORGE_RESULT`
line; a second run changes nothing. Not a git repo, or a rules marker without its pair:
it ends `blocked`. An interactive run may use the same script for steps 2–3.
`--new <slug>` adds a project folder (`../forge/references/projects.md`).

## What it does

### 1. Detect state

- `git rev-parse --show-toplevel` for repo root; cd there. If not a git repo, tell
  the user and offer `git init` (don't proceed without a repo — the discipline needs branches).
- Check whether `wiki/` exists, and whether `CLAUDE.md` / `AGENTS.md` exist.
- Read existing `CLAUDE.md`/`AGENTS.md` fully before touching them.

### 2. Scaffold the wiki

Create `wiki/` with these files **only if missing** (never overwrite). Use the
templates in `references/templates.md`, substituting `{PROJECT}` from the repo
directory name. Leave `{ONELINE}` as the placeholder `_filled by forge-discovery_`
— **do not ask the user for a one-liner here**. The proper brief intake belongs
to `forge-discovery`, which captures the full problem framing, not a sentence.

```
wiki/
├── index.md          map of content + reading order (links to BOTH layers below)
│   ── Project record ──
├── brief.md          stub — "filled by forge-discovery"
├── plan.md           stub — "filled by forge-plan"
├── architecture.md   stub — components/boundaries · data flow · central bet ·
│                     scale assumptions; v1 by forge-plan, reconciled by forge-ship
├── build-log.md      one entry per landed phase (appended by forge-ship)
├── decisions/        ADRs live here (NNNN-slug.md); create with .gitkeep
├── notes/            incident notes live here (YYYY-MM-DD-slug.md); .gitkeep
├── learnings.md      running review lessons (appended by forge-review)
├── retro.md          running build retrospectives (appended by forge-retro)
├── improvements.md   running "what I'd do with more time" + scope cuts
├── RULES.md          the full agent rules; the short block in AGENTS.md links here
├── .forge/           machine-ish state — config.yaml (reviewer, default auto)
│                     + taste.md (design-taste record, starts empty)
│   ── Knowledge base (ingested context) ──
└── knowledge/        living articles ingested by forge-wiki; maintained by forge-wiki MAINTAIN
    ├── INDEX.md            topic directory (stub — fills as topics form)
    └── _compilation-log.md ingest audit trail (header row only at init)
```

The `knowledge/` layer starts essentially empty — just `INDEX.md` and
`_compilation-log.md`. Topics and articles are created on demand by `forge-wiki`
when the user ingests context (email, research, business rationale, conversations).
`wiki/index.md` must include a **Knowledge base** section linking `[[knowledge/INDEX]]`.

If `wiki/` already exists, only add the missing files (including the `knowledge/`
layer if an older project predates it); report what was added. When this adds
`wiki/RULES.md` beside an existing `wiki/index.md`, add one `[[RULES]]` line to that
index, unless a line already links it.

### 3. Inject the rules into CLAUDE.md and AGENTS.md

The agent must be told to keep the wiki current. Inject the block from
`references/templates.md` (section "Agent rules block") into **both** `CLAUDE.md`
and `AGENTS.md`. It is short on purpose (about a dozen lines), because those files
load on every turn: the few rules that apply every turn and a link to
`wiki/RULES.md`, which holds the full text and is written in step 2 like the other
wiki files.

- The block is delimited by:
  `<!-- BEGIN:forge-wiki-rules -->` … `<!-- END:forge-wiki-rules -->`
- **Idempotent:** if those markers already exist in a file, replace the content
  between them with the current block (so re-running updates it, and an old long
  block becomes the short one). Otherwise append the block to the end of the file.
- If a file does not exist, create it containing the block. For `CLAUDE.md`, if it
  is being created fresh and an `AGENTS.md` exists, make `CLAUDE.md` just `@AGENTS.md`
  plus the block — or, if the user prefers a single source, ask (AskUserQuestion)
  whether `CLAUDE.md` should `@AGENTS.md` or carry its own copy.
- An existing `CLAUDE.md` that imports `@AGENTS.md` and has no markers is left alone
  once `AGENTS.md` carries the block; it already reads it from there.
- Never duplicate the block. Never edit outside the markers.

### 4. Establish phase/branch discipline

Confirm the base branch: origin's default branch, else `main` or `master` when one
exists, else the current branch (`scripts/init.mjs` picks it the same way; a project
copies the root plan's line). Record it in `wiki/plan.md`'s header. State the contract back to the user explicitly:

> Phases run on `phase/<n>-<slug>` branches off `<base>`. Commit freely on a phase
> branch; a finished phase merges back as exactly one squashed commit, only after
> its verifiable gate is green, with one `wiki/build-log.md` entry.

(Full contract: `../forge/references/branch-discipline.md`. `forge-ship`
enforces it. `forge-init` only sets it up and records the base branch.)

### 5. Report and offer to chain into discovery

List every file created and every file the rules block was injected into (created
vs. updated-in-place).

Then **offer (via AskUserQuestion)** to invoke `forge-discovery` right now to
build the real project brief. Two options:

- **Yes — run discovery now.** Recommended default. Chains directly into
  `forge-discovery`, which collects the full brief and replaces the
  `wiki/brief.md` stub + the `{ONELINE}` placeholder in `wiki/index.md`.
- **Not yet — I'll run it later.** Stop here; the scaffold is complete and the
  user can run `forge-discovery` (or `forge`) whenever they're ready.

If the user invoked `forge-init` as part of a `forge` orchestration run, defer
the offer to `forge` (it already handles "fresh project → setup → discovery →
plan → harden" chaining via its own AskUserQuestion). Standalone runs of
`forge-init` are the ones that need this offer.

## Result

End with the `FORGE_RESULT` line from `../forge/references/headless.md`.

## Rules

- **Never overwrite** an existing wiki file or content outside the markers.
- The wiki is the source of truth for the *why*. The rules block must make the
  agent record ADRs for decisions and notes for incidents — see the template.
- Don't write any feature/product code here. Setup only.

## References

- `references/templates.md` — every wiki file template + the CLAUDE/AGENTS rules block
