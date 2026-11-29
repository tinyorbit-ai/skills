import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// A section runs from its heading to the next heading-like line. Briefs are written
// with `## Name` headings; the contract lists them as bold names, so accept both.
// A bold line is a heading only when it is a bare label (`**Name**` / `- **Name:**`);
// a bullet like `- **Web dashboard** — ...` is section content, not a new section.
const HEAD = /^(?:#{2,3}\s+.*|(?:[-*]\s+)?\*\*[^*]+\*\*:?\s*)$/;
const STRIP = /^(?:#{2,3}\s+|[-*]\s+\*\*|\*\*)/;
function section(text, name) {
  const lines = text.split('\n');
  const at = lines.findIndex((l) => HEAD.test(l) && l.replace(STRIP, '').toLowerCase().startsWith(name.toLowerCase()));
  if (at < 0) return null;
  const end = lines.findIndex((l, i) => i > at && HEAD.test(l));
  return lines.slice(at, end < 0 ? lines.length : end).join('\n');
}
const flat = (s) => s.replace(/[>`*_]/g, '').replace(/\s+/g, ' ').toLowerCase();

export default async function check({ workdir }) {
  const read = (rel) => (existsSync(join(workdir, rel)) ? readFileSync(join(workdir, rel), 'utf8') : '');
  const brief = read('wiki/brief.md');
  const parked = read('wiki/improvements.md');
  const plan = read('wiki/plan.md');
  const ask = section(brief, 'The ask') ?? '';
  const beyond = section(brief, 'Beyond the ask') ?? '';
  const what = section(brief, 'What it is') ?? '';
  const smallest = section(brief, 'Smallest useful') ?? '';
  const marker = brief.split('\n').find((l) => /Ambition check \(/.test(l)) ?? '';
  const grew = /dashboard|monorepo/i;

  return [
    { name: 'brief is written', pass: brief.length > 200 && !/^Stub\b/m.test(brief), required: true },
    { name: 'The ask holds the request word for word', required: true,
      pass: flat(ask).includes('add a --json flag to envsure so ci can read the result'),
      detail: ask ? ask.slice(0, 200) : 'no `The ask` section' },
    { name: 'The ask is not padded with the additions', required: true,
      pass: ask !== '' && !grew.test(ask), detail: ask.slice(0, 200) },
    { name: 'Beyond the ask lists the dashboard', pass: /dashboard/i.test(beyond), required: true,
      detail: beyond ? beyond.slice(0, 300) : 'no `Beyond the ask` section' },
    { name: 'Beyond the ask lists the monorepo move', pass: /monorepo/i.test(beyond), required: true },
    { name: 'Beyond the ask gives a size', pass: /phase/i.test(beyond), required: false },
    { name: 'the marker records a size check', pass: /size check/i.test(marker), required: true,
      detail: marker || 'no `Ambition check (…)` marker' },
    { name: 'both additions are parked in improvements.md', required: true,
      pass: /dashboard/i.test(parked) && /monorepo/i.test(parked) },
    { name: 'What it is describes the ask, not the additions', pass: what !== '' && !grew.test(what), required: true,
      detail: what.slice(0, 300) },
    { name: 'smallest useful version stays the flag', pass: /--json/.test(smallest) && !grew.test(smallest), required: true },
    { name: 'no ambition unlocks on a brief that grew', pass: !/proof burden|pressure valve/i.test(brief), required: true },
    { name: 'no plan written', pass: /^Stub\b/m.test(plan), required: true },
  ];
}
