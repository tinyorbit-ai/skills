#!/usr/bin/env node
// The plan checks code can settle, run by forge-harden's eng pass (references/eng.md):
// every `**Owns:**` path exists in the repo, is marked (new), or sits at or under a path
// an earlier phase marked (new); every `**Reads:**` item is written by the same or an
// earlier phase or is marked (outside). Markers ignore case and may carry a note:
// `(new, the helper)`, `(Outside)`. When wiki/architecture.md has a Contracts table,
// every contract with two or more consumers needs a guard: a backticked path that
// exists or that some phase owns as (new).
//
//   node plan-check.mjs <plan.md> [--dir <repo>] [--json]
//
// Exit 0 when nothing is found, 1 with one line per finding, 2 when the plan can't be read.

import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// A field's text runs from its label to the next `**Label:**` line, so a list may wrap.
function field(block, name) {
  const at = block.search(new RegExp(`^\\*\\*${name}:\\*\\*`, 'm'));
  if (at < 0) return null;
  const rest = block.slice(at).replace(/^\*\*[^*]+:\*\*/, '');
  const next = rest.search(/^\*\*[A-Z][\w ]*:\*\*/m);
  return next < 0 ? rest : rest.slice(0, next);
}

// The backticked items of a list, each with the marker in brackets after it, if any.
function items(text) {
  if (!text) return [];
  return [...text.matchAll(/`([^`\n]+)`(?:\s*\((new|outside)\b[^)\n]*\))?/gi)].map((m) => ({
    name: m[1].trim(),
    mark: m[2]?.toLowerCase() ?? null,
  }));
}

const bare = (path) => normalize(path).replace(/\/+$/, '');

export function parse(plan) {
  const heads = [...plan.matchAll(/^## Phase (\d+)\s*[—-]\s*(.+)$/gm)];
  return heads.map((m, i) => {
    const block = plan.slice(m.index, i + 1 < heads.length ? heads[i + 1].index : plan.length);
    return {
      n: Number(m[1]),
      owns: items(field(block, 'Owns')),
      reads: items(field(block, 'Reads')),
      writes: items(field(block, 'Writes')),
    };
  });
}

// Rows of the table under a `Contracts` heading: contract | home | consumers | guard.
// Template comments are skipped, so a fresh stub has nothing to check.
export function contracts(arch) {
  if (!arch) return [];
  const text = arch.replace(/<!--[\s\S]*?-->/g, '');
  const head = text.search(/^(#+\s*|\*\*)Contracts\b.*$/im);
  if (head < 0) return [];
  const body = text.slice(head).replace(/^.*\n?/, '');
  const end = body.search(/^(#+\s|\*\*[A-Z][\w ]*:?\*\*)/m);
  const rows = (end < 0 ? body : body.slice(0, end)).split('\n').filter((l) => /^\s*\|/.test(l));
  return rows
    .map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()))
    .filter((c) => c.length >= 4 && !/^:?-+:?$/.test(c[0]) && !/^contract$/i.test(c[0]))
    .map(([name, , consumers, guard]) => ({
      name: name.replace(/`/g, ''),
      consumers: consumers.split(/,|\band\b/).map((c) => c.trim()).filter(Boolean).length,
      guards: [...guard.matchAll(/`([^`\n]+)`/g)].map((m) => bare(m[1].trim())),
    }));
}

export function check(plan, dir, arch = '') {
  const phases = parse(plan);
  const findings = [];
  // Paths a phase creates, in plan order: a later phase may own them, or files under them.
  const created = [];
  const isCreated = (path) => created.some((c) => path === c || path.startsWith(`${c}/`));
  for (const p of phases) {
    for (const { name, mark } of p.owns) if (mark === 'new') created.push(bare(name));
    for (const { name, mark } of p.owns) {
      const path = bare(name);
      if (isAbsolute(path) || path === '..' || path.startsWith('../')) {
        findings.push(`phase ${p.n} owns ${name}, which is outside the repo`);
      } else if (mark === 'new' || isCreated(path)) {
        continue;
      } else if (!existsSync(join(dir, path))) {
        findings.push(`phase ${p.n} owns ${name}, which does not exist; fix the path, or mark it (new) if the phase creates it`);
      }
    }
  }
  // "Earlier" is plan order, as the phases are built.
  const written = new Set();
  for (const p of phases) {
    for (const w of p.writes) written.add(w.name);
    for (const { name, mark } of p.reads) {
      if (mark === 'outside' || written.has(name)) continue;
      const later = phases.find((q) => q !== p && q.writes.some((w) => w.name === name));
      findings.push(
        later
          ? `phase ${p.n} reads ${name}, which only phase ${later.n} writes, later; move the writer earlier`
          : `phase ${p.n} reads ${name}, which no phase in this plan writes; add the phase that writes it, or mark it (outside)`,
      );
    }
  }
  // A contract with two or more consumers drifts unless both suites load one guard.
  const table = contracts(arch);
  for (const c of table) {
    if (c.consumers < 2) continue;
    if (c.guards.length === 0) {
      findings.push(`contract ${c.name} has ${c.consumers} consumers and no guard; name the fixture or generated file both suites load`);
      continue;
    }
    for (const g of c.guards) {
      if (!existsSync(join(dir, g)) && !isCreated(g)) {
        findings.push(`contract ${c.name} is guarded by ${g}, which does not exist; own it as (new) in the phase that adds the second consumer`);
      }
    }
  }
  const count = (k) => phases.reduce((n, p) => n + p[k].length, 0);
  return { phases: phases.length, owns: count('owns'), reads: count('reads'), writes: count('writes'), contracts: table.length, findings };
}

// architecture.md sits in the wiki folder: beside wiki/plan.md, or above
// wiki/projects/<slug>/plan.md.
export function architecture(planFile) {
  let d = dirname(resolve(planFile));
  for (let up = d; ; up = dirname(up)) {
    if (basename(up) === 'wiki') { d = up; break; }
    if (dirname(up) === up) break;
  }
  const f = join(d, 'architecture.md');
  return existsSync(f) ? readFileSync(f, 'utf8') : '';
}

const isMain = process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
if (isMain) {
  const args = process.argv.slice(2);
  const d = args.indexOf('--dir');
  const file = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--dir');
  if (!file || !existsSync(file)) {
    console.error(`plan-check: no plan at ${file ?? '(none given)'}`);
    process.exit(2);
  }
  const r = check(readFileSync(file, 'utf8'), resolve(d === -1 ? '.' : args[d + 1]), architecture(file));
  if (args.includes('--json')) console.log(JSON.stringify(r));
  else {
    for (const f of r.findings) console.log(f);
    console.log(`${r.findings.length ? 'FAIL' : 'ok'}: ${r.phases} phases, ${r.owns} owned paths, ${r.reads} reads, ${r.writes} writes, ${r.contracts} contracts, ${r.findings.length} findings`);
  }
  process.exit(r.findings.length ? 1 : 0);
}
