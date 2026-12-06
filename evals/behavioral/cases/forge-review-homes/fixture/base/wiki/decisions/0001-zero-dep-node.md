# 0001 — Zero-dependency Node

- **Status:** accepted (Phase 1) · part of [[index]]
- **Context:** one person's todo app; it should run anywhere Node ≥ 20 exists with
  no install or build step.
- **Decision:** plain Node, `node:http` + `node:test` only; plain HTML pages.
- **Why:** a framework is machinery the brief doesn't demand.
- **Alternatives considered:** Express (an install for a route table), a SPA
  framework (a build step for two pages).
- **Consequences:** routing and static serving are hand-written in `src/server.js`.
