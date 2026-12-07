# Architecture

**Components & boundaries:**
- `src/store.js` — the data rules over one in-memory db, persisted as JSON.
- `src/order.js` — the brief's todo order, kept apart because every screen shows it.
- `src/server.js` — the HTTP route table and static files. Routes parse and respond;
  the store holds the rules.
- `public/` — the web pages.

**Data flow:** page → HTTP route → store → JSON file. `GET /todos` returns the list
already in order; the page renders it as given.

**Central bet:** one process and one JSON file are enough for one person's todos.
Revisit past ~10k todos.

**Scale assumptions:** whole-file save is fine to ~10k todos; nothing in the plan
needs more.

**Parts list:** `node:http` (server — brief: zero deps), `node:test` (tests — brief:
zero deps).
