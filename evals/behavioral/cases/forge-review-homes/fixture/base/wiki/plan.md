# Plan

Base branch: `main`. One branch per phase; squash-merge on ship; never commit to
main directly.

## Phase 1 — Todos end to end
**Branch:** `phase/1-todos`
**Goal:** create, complete and list todos over HTTP and on the web page, in the brief's order.
**Verifiable gate:** `npm run smoke` prints `first: Pay rent` and `smoke ok`; `npm test` passes.
**Design:** none
**Work:**
- `src/store.js` — todos, validation, undo
- `src/order.js` — the brief's order
- `src/server.js` — route table, static files
- `public/index.html` — the list page
**Decisions:** [[decisions/0001-zero-dep-node]]

## Phase 2 — Organise
**Branch:** `phase/2-organise`
**Goal:** lists, due dates, reminders, comments, steps, recurrence, archive, search, stats and import/export.
**Verifiable gate:** `npm run smoke` prints `smoke ok`; `npm test` passes.
**Design:** none
**Work:**
- store and routes for each feature
**Decisions:** [[decisions/0001-zero-dep-node]]

## Phase 3 — Tags and an offline view
**Branch:** `phase/3-tags-offline`
**Goal:** todos carry tags, and `GET /tags` lists each tag with its open-todo count as `#tag (n)` lines. `/offline.html` shows the last list the main page fetched, in the brief's order, and lets me tick items off with no network.
**Verifiable gate:** `npm run smoke` prints `tags: #errands (2)` and `smoke ok`; `npm test` passes.
**Design:** none
**Work:**
- tags: add, remove, list by tag, and the `GET /tags` summary
- `public/offline.html` — reads the cached list, re-sorts after a tick, self-contained ([[decisions/0002-offline-page-self-contained]])
- tests for both
**Decisions:** [[decisions/0001-zero-dep-node]], [[decisions/0002-offline-page-self-contained]]
