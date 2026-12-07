// Run: node --test skills/forge-harden/scripts/plan-check.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { architecture, check } from './plan-check.mjs';

function repo(files) {
  const dir = mkdtempSync(join(tmpdir(), 'plan-check-'));
  for (const f of files) {
    mkdirSync(join(dir, f, '..'), { recursive: true });
    writeFileSync(join(dir, f), '');
  }
  return dir;
}

const plan = `# Plan
## Phase 1 — Accounts
**Branch:** \`phase/app-1-accounts\`
**Owns:** \`ios/App/RootView.swift\`, \`ios/App/Account.swift\` (new)
**Writes:** \`user.id\`
**QA:** xcode

## Phase 2 — Billing
**Branch:** \`phase/app-2-billing\`
**Owns:** \`ios/RootView.swift\`,
  \`../outside.txt\`
**Reads:** \`user.id\`, \`user.plan\`, \`store.prices\` (outside)
**Writes:** none

## Phase 3 — Plans
**Owns:** \`ios/App/RootView.swift\`
**Writes:** \`user.plan\`
`;

test('a guessed path, a path outside the repo and a read written later are named', () => {
  const r = check(plan, repo(['ios/App/RootView.swift']));
  assert.deepEqual(r.findings, [
    'phase 2 owns ios/RootView.swift, which does not exist; fix the path, or mark it (new) if the phase creates it',
    'phase 2 owns ../outside.txt, which is outside the repo',
    'phase 2 reads user.plan, which only phase 3 writes, later; move the writer earlier',
  ]);
});

test('a read nobody writes is named', () => {
  const r = check(plan.replace('**Writes:** `user.plan`', '**Writes:** none'), repo(['ios/App/RootView.swift', 'ios/RootView.swift', '../x']));
  assert.ok(r.findings.includes('phase 2 reads user.plan, which no phase in this plan writes; add the phase that writes it, or mark it (outside)'));
});

test('a plan with no Owns or Reads lines has nothing to find', () => {
  const r = check('## Phase 1 — Thin\n**Branch:** `phase/1-thin`\n**Verifiable gate:** `npm test`\n', repo([]));
  assert.deepEqual(r.findings, []);
  assert.equal(r.phases, 1);
});

test('a path an earlier phase creates is fine later, and so is anything under it', () => {
  const p = `## Phase 1 — Helper
**Owns:** \`src/helper/\` (new, the helper), \`src/Thing.ts\` (NEW)
**Writes:** \`helper.api\`

## Phase 2 — Use it
**Owns:** \`src/helper/index.ts\`, \`src/helper\`, \`src/Thing.ts\`, \`src/helperish.ts\`
**Reads:** \`helper.api\`, \`billing.rates\` (Outside), \`tax.table\` (outside, from finance)
`;
  const r = check(p, repo([]));
  assert.deepEqual(r.findings, [
    'phase 2 owns src/helperish.ts, which does not exist; fix the path, or mark it (new) if the phase creates it',
  ]);
});

test('a path created only in a later phase still fails earlier', () => {
  const p = `## Phase 1 — Early
**Owns:** \`src/late.ts\`

## Phase 2 — Late
**Owns:** \`src/late.ts\` (new)
`;
  assert.deepEqual(check(p, repo([])).findings, [
    'phase 1 owns src/late.ts, which does not exist; fix the path, or mark it (new) if the phase creates it',
  ]);
});

const arch = `# Architecture
<!-- | Contract | Home | Consumers | Guard |
| example | \`x.js\` | a, b | \`missing/in/comment.json\` | -->

## Contracts
| Contract | Home | Consumers | Guard |
|---|---|---|---|
| todo order | \`src/order.js\` | server, offline page | \`test/fixtures/order.json\` |
| post fields | \`src/post.ts\` | api, bot script | none |
| tag shape | \`src/tags.js\` | server, cli | \`test/fixtures/tags.json\` |
| config | \`src/config.js\` | server | none — one surface |

## Drivers
| queue | \`src/queue.js\` | a, b | none |
`;

test('a shared contract needs a guard that exists or that a phase creates', () => {
  const p = `## Phase 1 — Tags
**Owns:** \`test/fixtures/tags.json\` (new)
`;
  const r = check(p, repo(['test/fixtures/order.json']), arch);
  assert.deepEqual(r.findings, [
    'contract post fields has 2 consumers and no guard; name the fixture or generated file both suites load',
  ]);
  assert.equal(r.contracts, 4);
});

test('a missing guard nobody owns is named', () => {
  const r = check('## Phase 1 — Thin\n', repo([]), arch);
  assert.ok(r.findings.includes(
    'contract todo order is guarded by test/fixtures/order.json, which does not exist; own it as (new) in the phase that adds the second consumer',
  ));
});

test('a one-surface app and a fresh stub have nothing to find', () => {
  const stub = '# Architecture\n<!-- ## Contracts\n| a | `b` | c, d | `e` | -->\n';
  assert.deepEqual(check('## Phase 1 — Thin\n', repo([]), stub).findings, []);
  const one = '## Contracts\nnone — one surface\n';
  assert.deepEqual(check('## Phase 1 — Thin\n', repo([]), one).findings, []);
});

test('architecture.md is found beside a root plan and above a project plan', () => {
  const dir = repo(['wiki/projects/app/plan.md', 'wiki/plan.md']);
  writeFileSync(join(dir, 'wiki/architecture.md'), arch);
  assert.equal(architecture(join(dir, 'wiki/plan.md')), arch);
  assert.equal(architecture(join(dir, 'wiki/projects/app/plan.md')), arch);
});

test('a bold Contracts label and "and" between consumers are read too', () => {
  const bold = `**Contracts:**
| Contract | Home | Consumers | Guard |
|---|---|---|---|
| order | \`src/order.js\` | server and offline page | none |

**Drivers:** none
| x | \`y\` | a, b | none |
`;
  assert.deepEqual(check('## Phase 1 — Thin\n', repo([]), bold).findings, [
    'contract order has 2 consumers and no guard; name the fixture or generated file both suites load',
  ]);
});
