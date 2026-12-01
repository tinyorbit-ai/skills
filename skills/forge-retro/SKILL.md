---
name: forge-retro
description: Forge build retrospective — reads wiki/build-log.md, learnings and git history since the last retro, writes what shipped and what to improve, and files lessons into the wiki. Run by forge after the last phase lands. Use when asked for a "forge retro" or "what did we ship" in a forge project.
---

# forge-retro

Looks back across landed phases and turns scattered build-log/learnings into a
synthesis you can act on. The only forge skill that reasons across the whole arc.

## When it runs

- **Auto:** `forge` invokes this at **Done** — every plan phase has a build-log
  entry **and no `wiki/retro.md` entry yet covers the latest landed phase**.
  `forge` skips the call when the latest phase is already retro'd, so a repeated
  `/forge` at Done doesn't re-run it. (Also fine to run at any milestone.)
- **Standalone:** on demand, scoped to "since the last `wiki/retro.md` entry" (or
  all history if none).

## Process

1. **Gather the arc.** Read `wiki/build-log.md` (phases, gates met),
   `wiki/learnings.md` (review lessons), `wiki/notes/` (incidents), and
   `git log --oneline <base>` since the last retro (one squashed commit per phase —
   that's the intended grain). Optionally diff stats per phase. With a project, its
   `retro.md`, `build-log.md` and `improvements.md` are in `wiki/projects/<slug>/`
   (`../forge/references/projects.md`); learnings and notes stay shared at `wiki/`.

2. **Synthesize, don't list.** Produce:
   - **What shipped** — the phases, what each delivered, told as one coherent story
     of the build, not a changelog.
   - **The trend lines** — review finding counts and harden/polish score deltas
     across phases (each review/harden report recorded them, per `../forge/references/scoring.md`). Falling counts = the learnings loop is working —
     say so; rising counts = a process finding to dig into. Also: which learnings
     were *applied* most ("Prior learning applied" mentions) and which never fired
     (retire candidates).
   - **Recurring patterns** — across learnings/incidents: the same class of issue
     showing up (e.g. "three phases needed error-path fixes in review"). Patterns,
     not anecdotes.
   - **What went well** — practices worth keeping; where the discipline paid off.
     Name them so they're reinforced.
   - **What to improve** — concretely, as process changes (e.g. "add an explicit
     concurrency check to forge-build's edge list"), not vague aspiration. Honest
     about friction, never framed as "go faster".
   - **What can now be deleted** — the pass no diff-scoped review can do, because
     each review only ever sees one phase's diff. Across the whole landed arc, look
     for: paths a later phase superseded but left alive, abstractions that never got
     their second caller, config nobody sets, a dependency down to one call site,
     tests that duplicate each other or outlived the behavior they covered, and
     anything kept "for compatibility" whose consumer you can no longer name. Name
     each with the phase that obsoleted it. This is the arc's accumulated cost, and
     it only ever grows if nobody looks (`../forge-principles/references/simplicity.md`).
   - **Open threads** — unresolved taste decisions, deferred items still pending.

3. **File it back into the wiki:**
   - Prepend a dated entry to `wiki/retro.md` (the synthesis above, tight).
   - Promote durable lessons into `wiki/learnings.md` (so future builds enforce
     them) and concrete deferrals/action items into `wiki/improvements.md`.
   - **Prune `wiki/learnings.md`** so it does not only grow. Delete an entry that is
     struck as retired, contradicted by a later one, or now enforced by a test, lint,
     rule or ADR (name where it went). Merge duplicates into one entry. Git history
     is the record; no archive file. With the user there, ask one question for the
     doubtful ones; headless, remove only the clear cases and list the doubtful ones.
     Report the entry count before and after.
   - File the deletion candidates as a **`## Subtract`** section in
     `wiki/improvements.md`, each with the phase that obsoleted it and the caller
     check that found it dead — so a later phase can act on them as ordinary work.
     Retro names them; it doesn't delete code itself.
   - Link from `wiki/index.md`. Then run `forge-wiki` MAINTAIN with `--fix` (indexes
     regenerated, safe health fixes applied) — a retro leaves the whole wiki
     consistent, not just its own entry. Tell the user exactly what you filed.

4. **Report.** Present the synthesis to the user directly — this is meant to be
   read, not just stored. Lead with the one pattern most worth acting on.

## Result

End with the `FORGE_RESULT` line from `../forge/references/headless.md`.

## Rules

- Synthesis over enumeration — if it reads like a commit list, it's not done.
- Craft and process only; never velocity, output count, or business.
- Evidence-based: every claimed pattern cites the phases/learnings it came from.
- Read-and-reflect plus wiki writes only — no feature code, no shipping. The
  subtraction pass *names* what can go; a later phase does the deleting.
- "Held scope / went slower deliberately" is success, recorded as such.
