# Homes — architecture that extends without a rigid structure

Detail for rule 14. The aim is an app that is easy to extend and to scale, with no
folder layout imposed. Forge asks questions; the project's shape and its framework
answer them.

## Three questions every shape asks

1. **What does it do without the surface?** That logic is the home. Every surface
   (web, CLI, MCP, native, agent, worker, script) calls it.
2. **Who calls it today, and who does the brief name next?** Those are the callers.
   A guessed caller counts for nothing.
3. **Which rule is stated in two places, and what fails when they disagree?** If the
   answer is "nothing", the copies will drift. Add the shared test file.

## Per shape

| Shape | Ask |
|---|---|
| Script | Does any rule leave the file (a config another tool reads, output a parser consumes)? If not, one file is the home. Contracts: none — one surface. |
| CLI | Is the command layer only argument parsing and printing? Could a test call the feature without spawning the binary? |
| Web app | Do routes and pages call feature modules, or hold the logic? Does any page re-implement a server rule (sorting, validation, pricing) in its own script? |
| Mobile or native + server | Which wire shapes cross the language boundary? Do both sides' tests load the same fixture or a generated type? |
| Monorepo | Which package owns each shared shape? Does any package hand-copy another's types, tables or API instead of importing it? |
| Framework app | What do the framework's conventions already decide? Follow them; don't layer a second structure on top. |
| Firmware | Which protocol or register map is shared with a host tool? Do both build from one definition or test against one capture? |

## The rules in detail

- **Contracts.** A rule or data shape with consumers on two sides of a language,
  process, repo or agent boundary is a contract. Its guard is a fixture or generated
  file both test suites load, so a change on one side goes red on the other. A
  prose agreement or an ADR is not a guard.
- **Build the app once.** Wire services in one place. HTTP, MCP, CLI and workers
  receive the built app; none of them builds its own. If there is an adapter table
  (a tracker, a sender, a provider), every call goes through it.
- **Feature homes.** Organise by feature, not layer. A new feature gets its own
  module. Shared files (server, db, main, router) wire features and hold no feature
  logic. One home is not one file: a feature can span a few files in one place.
- **Size budget.** A file over ~800 lines that a change grows gets the touched
  feature split out in that change. Leave untouched features where they are. Moving
  code is not adding parts, so economy never argues against the split.
- **Drivers.** A swappable driver (queue on a local table today, a hosted queue at
  scale) is earned only by infrastructure the architecture's scale assumptions say
  will change. Name today's driver. Everything else talks to its dependency directly.
- **Frameworks.** A framework's own structure is the home layout. Don't add a layer
  that re-wraps it.

## Lessons behind the rule

Copies that drift:

- Desk's bot script hand-copied post fields. Zod dropped a renamed key silently.
- Engageatron's tests faked Contentatron's tables and ActionWorker's API by hand, so
  they kept passing after the real shapes changed.
- arnold's Swift app and Go helper had no fixtures shared with the TypeScript side.
- hermesOS had three copies of DB-identity parsing that disagreed.
- Contentatron built its services twice, for HTTP and MCP. The MCP copy skipped the
  vetted Claude binary and its version floor.
- arnold had a tracker table, and two call sites still called Jira directly.

What held everywhere it existed: one fixture or generated file both suites load
(the hermesOS canvas contract, safe-inbox's `test-vectors/`). Prose agreements and
ADRs alone eroded.

Monster files:

- Engageatron's `src/db/client.ts` reached 8,279 lines: 74 exported functions over
  8+ features. arnold's `server.ts` reached 8,336 and `db.ts` 6,465.
- The cause was organising by layer (all queries in db, all routes in server) and
  "match the codebase" read as "append to the big file". Nothing checked size.

Drivers:

- The five projects added drivers where a real reason existed (model provider,
  publisher, sender, todo source). Drivers added anywhere else were judged bloat.
