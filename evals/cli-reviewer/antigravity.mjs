#!/usr/bin/env node
// Credentialed installation smoke check. Run explicitly on a signed-in machine.
// Uses the documented reviewer command to read a disposable, non-sensitive file.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const reference = readFileSync(new URL('../../skills/forge/references/reviewer-agents.md', import.meta.url), 'utf8');
const command = reference.match(/\| Antigravity \(Google\) \| `agy` \| `([^`]+)`/u)?.[1];
if (!command) throw new Error('No Antigravity reviewer command in the reference');
const tokens = command.match(/"[^"]*"|\S+/gu).map(token => token.replace(/^"|"$/gu, ''));
const root = mkdtempSync(join(tmpdir(), 'antigravity-reviewer-'));
try {
  const artifact = join(root, 'artifact.txt');
  const sentinel = `ANTIGRAVITY_FILE_${randomUUID()}`;
  writeFileSync(artifact, sentinel);
  const prompt = `Read the artifact at ${artifact}. Reply with only its exact contents. Make no edits and run no commands.`;
  const output = execFileSync(tokens[0], tokens.slice(1).map(token => token === '<prompt>' ? prompt : token), {
    cwd: root, encoding: 'utf8', timeout: 300_000, stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (output.trim() !== sentinel) throw new Error('Reviewer did not return the file contents');
  if (readFileSync(artifact, 'utf8') !== sentinel) throw new Error('Reviewer changed the artifact');
  console.log('PASS: documented Antigravity reviewer command reads the artifact and returns its contents');
} finally {
  rmSync(root, { recursive: true, force: true });
}
