# The `## Review` block

Read this file in full at forge-harden step 5, or when a persona runs standalone and
writes the block itself. Append (or replace) the section in `wiki/plan.md`:

```markdown
## Review

**Lock status:** pending
**Size (before → after hardening):** phases <N>→<M> · risk contracts <N>→<M> · parts <N>→<M>
**Mode:** interactive | --auto
**Personas run:** eng, security[, design][, dx][, scope]
**Adversarial reviewer:** <codex | antigravity | claude | none — reason>

### Findings fixed
- <persona>: <one-line summary of what was fixed in the plan>

### Economy sweep — cuts
- <obligation cut> (added by <persona>; why it didn't earn its place)

### Auto-decisions (--auto mode only)
- <decision> → <chosen option> (principle <N>)

### Open taste decisions
- <decision — framed as Decision Brief; includes persona-vs-persona collisions>

### User Challenges (never auto-decided)
- <user's chosen direction> ← challenged by <who>; <one-line case>

### Reviewer delta grades & disagreements
- <delta claimed> → <upheld | rejected — why>
```

`Lock status` and the heading are machine-read (`../forge/scripts/status.mjs`); keep
both exactly. `Size` counts the plan's phases, risk contracts and the parts list in
`wiki/architecture.md`, before the first pass and after the last. A hardening run that
grows the plan says so here, where the person locking it will see it.
