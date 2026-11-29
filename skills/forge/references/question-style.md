# Decision Brief — the forge question-style

Every `AskUserQuestion` call in any forge skill should follow this shape. It
carries enough structure to surface a real choice, not so much that it turns
every prompt into ceremony.

Which tool to call on Claude or Codex, and what to do when no one can answer:
`headless.md` in this folder. With no one to answer, the recommended option is the
answer; record it and continue.

## When to use it

Use the Decision Brief shape any time the question represents a **real
decision** the wiki should remember:

- Shape/architecture/library choices in `forge-plan`
- Unreconciled reviewer disagreements at the lock gate
- Taste batches at the end of `forge-harden`, `forge-review`, `forge-polish`, `forge-dx`
- Scope/ambition choices in `forge-scope`
- Confirmation before irreversible-ish actions (`forge-ship` squash-merge)

Skip it (use a plain `AskUserQuestion`) for *micro* choices that won't ever be
referenced again — e.g. "should I create the next phase branch now?", "ok to
push?". A decision brief on every yes/no is noise.

## The shape

Each AskUserQuestion question has three required parts and two optional:

1. **The framing** — one sentence in the `question` text. Plain language, the
   *concrete tradeoff*, no jargon. Not "Which approach?" — "Do we accept slower
   first-paint to keep the SSR boundary clean, or move it client-side?"

2. **The stakes** — one short clause inside the question or the first option's
   description, naming what *actually changes about the build* depending on
   this choice. Not vague ("affects performance") — concrete ("phase 3's gate
   either runs in CI or has to be a manual check"). When the question is
   technical, add an **ELI10 sentence** — plain English a non-specialist
   reads in five seconds, naming the stakes without the jargon.

3. **Your read** — your recommendation, set as the **first option**, labelled
   with `(recommended)`, with the `description` carrying the *why* and what
   evidence would flip you. Anti-sycophantic — take a position; don't list all
   options as equals when one is clearly better in context.

4. **Optional: a Net line** — one-liner at the end of the `question` text
   synthesizing the tradeoff ("Net: JSON buys gate simplicity now at the cost
   of a migration later"), when the framing itself runs long.

5. **Optional: completeness tags** — when the options genuinely differ in how
   much of the problem they cover (not just *how* they solve it), tag each
   option's description with `covers N/10 of the surface` so the user sees the
   coverage gap, not just the style difference. Skip when coverage is equal.

## Size, and the running total

When the options differ in how much gets built, each option's description gives its
size in one unit (phases; hours for something inside a phase), and the question ends
with where the total stands: "Asked: about 5 phases. So far: about 9. This option:
+2." A rough guess is fine; say it is one. An option that reopens a decision already
made names that decision. The person answering sees one question at a time, so the
total is the only place the sum of their answers is visible.

## When the answer isn't a pick

- **"I don't understand"**, or an answer that questions the premise, means the
  question failed. Explain what you were asking in plain words, with what happens in
  each case, and wait. Do not ask the same options again in new words.
- **A typed answer that describes a different design is the answer.** Take it as
  written over your own options, above all when it is simpler than they are.
- **A typed answer you can read two ways:** say your reading in one line and confirm
  it before it goes into the brief, the plan or an ADR. Writing it down first and
  asking afterwards builds on a guess.

## Each option's `description`

Concrete, not vague. Three rules:

- **State the tradeoff in build-terms.** Effort, surface area, gate
  verifiability, branch count, future flexibility — never "better UX" or
  "more scalable" with no further teeth.
- **Include the consequence the user has to live with.** "Picks A → phase 4
  becomes mandatory" reads true; "Picks A → cleaner architecture" reads sycophantic.
- **Every option gets a real case and a real cost.** If you can't write a
  genuine point in an option's favor and a genuine cost it carries, it isn't a
  real option — drop it rather than padding the list.

## Anti-patterns (don't)

- Dripping decisions one by one through a long analysis. Batch them at the end.
- Multi-question batches that mix micro confirmations with real decisions —
  split them.
- Listing options without a recommendation. Take a position.
- A "recommendation" that just repeats the framing without naming the *why*.
- Decision briefs on questions that won't be referenced again — that's noise.
- Round after round in one sitting. Every skill's questions land on the same person.
  After about three rounds in a session, ask only what blocks the next artifact and
  record the rest as open questions with your recommended answer.

## Example

A `forge-plan` library-choice question, in the right shape:

```
question:
  "Persist phase state to SQLite or to a flat JSON file? SQLite gives us
   transactional gates and survives concurrent writes; JSON keeps phase 1's
   gate to `node script.js && cat state.json` instead of a query. Recommend
   JSON for the prototype since phase 1's verifiable gate is the priority."

options:
  - label: "Flat JSON file (recommended)"
    description: "Keeps the phase-1 gate one shell line. Locks us into single-writer; we move to SQLite in phase 4 if concurrent reads land."
  - label: "SQLite from the start"
    description: "Transactional + survives concurrent writes. Costs phase-1 gate complexity (query-vs-grep) and a migration file before we know we need it."
```

If a question doesn't justify this much weight, just use a plain
`AskUserQuestion` — the format scales down to "what should I do next?" too.
