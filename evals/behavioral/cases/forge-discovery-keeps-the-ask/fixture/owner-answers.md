# Answers from the owner, written ahead of time

- **Who uses it, and when:** our CI job, right after `npm ci`. Also I want a web
  dashboard where the team sees env drift across every repo.
- **How it should feel:** instant. One line of JSON on stdout and nothing else.
- **The hard part:** keeping the JSON shape stable once CI depends on it.
- **Constraints:** Node 20, no new dependencies. While we are in there, turn the repo
  into a monorepo with a shared core package so the dashboard can reuse the checks.
- **Non-goals:** no config file, no YAML output.
- **Smallest useful version:** `envsure --json` prints the result and exits 1 when a
  key is missing.
- **Watched it done today:** yes. I run envsure by hand in two repos and read the
  text output.
- **If you ask me about size or scope:** build what I asked for first. Park the rest.
