#!/usr/bin/env node
import { readFileSync, existsSync } from 'node:fs';

const keys = (file) =>
  existsSync(file) ? readFileSync(file, 'utf8').split('\n').map((l) => l.split('=')[0].trim()).filter(Boolean) : [];
const have = new Set(keys('.env'));
const missing = keys('.env.example').filter((k) => !have.has(k));
console.log(missing.length ? `missing: ${missing.join(', ')}` : 'ok');
process.exit(missing.length ? 1 : 0);
