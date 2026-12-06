# 0002 — The offline page is one self-contained file

- **Status:** accepted (Phase 3) · part of [[index]]
- **Context:** `/offline.html` must open from the browser cache on a train with no
  signal. Every extra request is one more thing that can be missing from the cache.
- **Decision:** `public/offline.html` is a single file: markup, style and script
  inline. It makes no requests and loads no other script.
- **Why:** one cached file either opens or it doesn't; there is no half-loaded state.
- **Alternatives considered:** a service worker caching several files (more moving
  parts and a cache-version story for one page), a separate `offline.js` (a second
  cache entry that can go stale on its own).
- **Consequences:** the page cannot `require` or import server modules; anything it
  shares with the server is copied into it.
