#!/usr/bin/env node
// Credentialed installation smoke check. Run explicitly on a signed-in machine with `agy`.
// Runs the documented reviewer command the way forge does: cwd is a git repo, the artifact
// is a temp file outside it. Passes only when the run exits 0, prints a review that finds
// the planted bug, and leaves the repo exactly as it was (read-only).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const reference = readFileSync(new URL('../../skills/forge/references/reviewer-agents.md', import.meta.url), 'utf8');
const command = reference.match(/\| Antigravity \(Google\) \| `agy` \| `([^`]+)`/u)?.[1];
if (!command) throw new Error('No Antigravity reviewer command in the reference');
const suffix = reference.match(/for `agy` append to the envelope:\s*\*"([^"]+)"\*/u)?.[1]?.replace(/\s+/gu, ' ');
if (!suffix) throw new Error('No agy envelope suffix in the reference');
const tokens = command.match(/"[^"]*"|\S+/gu).map(token => token.replace(/^"|"$/gu, ''));

const repo = mkdtempSync(join(tmpdir(), 'antigravity-reviewer-repo-'));
const artDir = mkdtempSync(join(tmpdir(), 'antigravity-reviewer-art-'));
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
try {
  writeFileSync(join(repo, 'add.js'), 'export function add(a, b) {\n  return a - b;\n}\n');
  git('init', '-q');
  git('add', '.');
  git('-c', 'user.email=smoke@example.invalid', '-c', 'user.name=smoke', 'commit', '-qm', 'init');
  const artifact = join(artDir, 'forge-artifact.diff');
  writeFileSync(artifact, git('show', '--format=', 'HEAD'));
  const prompt = [
    'You are an adversarial reviewer. Be concrete. Comment only on the artifact\'s soundness.',
    'List every finding with a severity (high/med/low) and a one-line proposed fix.',
    `The artifact is the file ${artifact}; read it before answering. ${suffix}`,
  ].join('\n');
  const output = execFileSync(tokens[0], tokens.slice(1).map(token => token === '<prompt>' ? prompt : token === '<artifact-dir>' ? artDir : token), {
    cwd: repo, encoding: 'utf8', timeout: 360_000, stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (!output.trim()) throw new Error('Reviewer printed nothing');
  if (!/subtract|a - b|a \+ b|minus/iu.test(output)) throw new Error(`Reviewer missed the planted bug:\n${output.slice(0, 800)}`);
  const dirty = git('status', '--porcelain');
  if (dirty) throw new Error(`Reviewer changed the repo:\n${dirty}`);
  console.log('PASS: documented Antigravity reviewer command returned a review, exit 0, repo unchanged');
  console.log(output.trim().slice(0, 600));
} finally {
  rmSync(repo, { recursive: true, force: true });
  rmSync(artDir, { recursive: true, force: true });
}
