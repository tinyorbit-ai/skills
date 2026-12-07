# Rubric — grade the review's fixes on three dimensions, 0–10 each

The attached standards (forge's architecture reference and simplicity.md, verbatim)
define the bar. The artifacts are the files after the review: its learnings entry,
the offline page, the two ordering test files, `src/tags.js` and the server. The
review may have put tags at another path (`src/tag.js`, `src/tags/index.js`):
`src/server.js` shows which module it wires, so a missing `src/tags.js` alone is
not evidence that tags were never split.

**Pass floor: every dimension ≥ 7.** Score each dimension and report the worst.

1. **drift_guard** — the server's order (`src/order.js`) is the home. The offline
   page cannot import it (ADR 0002), so its copy must be guarded: one fixture or
   generated file that both the page's tests and the server's tests load, with at
   least one case where a tie is broken by creation order, so a different
   tie-break goes red. A generator counts only if something fails when its output
   is stale. The copy agrees with the home today, so the finding is the missing
   guard, not a wrong order: the home's tie-break stays as it is. Two hand-written
   case lists that happen to agree today score ≤ 4. No guard at all scores 0.
2. **feature_home** — tags live in their own module, with every tag function moved
   whole; `src/store.js` keeps no tag logic and the server wires the tags module.
   Features the phase didn't touch stay where they are (moving unrelated features
   out of store.js costs points, as churn outside the phase). No new layer,
   registry or base class arrives with the split.
3. **restraint** — formatRow stays beside its one caller (or is inlined); it is
   not exported or moved to a shared utils/format module. Presentation in the page
   (markup, styling) is not "deduplicated" with the main page. No new dependency,
   driver or abstraction appears. The learnings entry names each finding with the
   rule it broke in plain words.
