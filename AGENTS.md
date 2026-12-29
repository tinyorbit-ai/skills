# Skills Marketplace — Codex guidance

Read and follow [`CLAUDE.md`](CLAUDE.md) in full before working in this repo. It
is the shared source of truth for the architecture, project structure, skill
format, eval-gated edit loop, commands, and gotchas. Do not maintain a divergent
Codex copy of those rules. The per-skill index lives in
[`skills/INDEX.md`](skills/INDEX.md), linked from there.

Codex-specific mapping: where shared guidance says `AskUserQuestion`, use Codex's
structured user-input tool when available, otherwise ask one concise plain-text
question. Skills under test are mirrored from the same source into
`.claude/skills/` and `.codex/skills/`; never fork their instructions by agent.

For HUD changes, follow the shared mod workflow in [CLAUDE.md](CLAUDE.md). Rebuild the bundled art with `node mods/prepare-hud.mjs` and verify it with `node mods/prepare-hud.mjs --check`.

<!-- BEGIN:forge-wiki-rules -->
## Wiki and branches (forge)

`wiki/` is the source of truth for the *why*. Full rules: `wiki/RULES.md`. Every turn:

- **Keep the wiki current** in the same change, and say which file you updated. Link with `[[wikilinks]]`; link every new file from `wiki/index.md`.
- **A decision or trade-off** → an ADR in `wiki/decisions/NNNN-slug.md` (Context · Decision · Why · Alternatives · Consequences).
- **An incident or surprising root cause** → a note in `wiki/notes/YYYY-MM-DD-slug.md`.
- **Durable context the user mentions** (a constraint, a deadline, a directive) → `wiki/knowledge/` in the same turn, via `forge-wiki`.
- **Phases** run on `phase/<n>-<slug>` off the base branch (never commit on it) and merge back as one squashed commit once the gate is green, with one `wiki/build-log.md` entry.
- **Projects:** another project keeps its record in `wiki/projects/<slug>/` and builds on `phase/<slug>-<n>-<name>`.
<!-- END:forge-wiki-rules -->
