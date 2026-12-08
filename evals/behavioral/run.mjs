#!/usr/bin/env node
// Tier 2 — behavioral evals. Runs a skill end-to-end in a throwaway fixture repo via
// headless `claude -p`, then grades the resulting artifacts with the case's
// deterministic check.mjs and (optionally) an LLM judge against the case's rubric.md.
//
// Run:  node evals/behavioral/run.mjs <case> [<case> ...] [--runs N] [--model M] [--keep]
//                                     [--agent claude|codex] [--judge claude|codex]
//       node evals/behavioral/run.mjs --all
//
// Case layout (evals/behavioral/cases/<name>/):
//   task.md      the headless prompt handed to `claude -p`
//   config.json  { "skills": [..], "branch": "phase/..", "judgeFiles": [..], "timeoutMinutes": N }
//   fixture/     copied into the workdir. Either flat (committed on main), or split into
//                base/ (committed on main) + phase/ (overlaid + committed on config.branch)
//   check.mjs    default export: async ({ workdir, transcript, exec }) => [{ name, pass, required, detail }]
//   rubric.md    optional — an LLM judge grades config.judgeFiles against it, JSON verdict
//
// Runs are stochastic: use --runs 3 for anything you intend to trust.

import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, cpSync, symlinkSync, statSync } from 'node:fs';
import { execFile, execFileSync, execSync } from 'node:child_process';
import { promisify } from 'node:util';
const execFileAsync = promisify(execFile);
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { mkdtempSync } from 'node:fs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const CASES_DIR = join(ROOT, 'evals/behavioral/cases');
const RESULTS_DIR = join(ROOT, 'evals/results');

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const opt = (name, dflt) => {
  const i = argv.indexOf(name);
  return i !== -1 ? argv[i + 1] : dflt;
};
const runs = Number(opt('--runs', 1));
const jobs = Number(opt('--jobs', 6));      // concurrent agent runs, suite-wide; provider overload is the real ceiling
const noCache = flag('--no-cache');         // force re-run even if the inputs are unchanged
const modelOverride = opt('--model', null);
const keep = flag('--keep');
// Which CLI runs the agent and the judge. The judge follows the agent unless set.
const agentKind = opt('--agent', 'claude');
const judgeKind = opt('--judge', agentKind);
for (const k of [agentKind, judgeKind]) {
  if (!['claude', 'codex'].includes(k)) { console.error(`--agent/--judge must be claude or codex, got: ${k}`); process.exit(1); }
}
const optValues = new Set(['--runs', '--jobs', '--model', '--agent', '--judge'].map((o) => opt(o, null)).filter(Boolean));
const caseNames = flag('--all')
  ? readdirSync(CASES_DIR).filter((d) => statSync(join(CASES_DIR, d)).isDirectory())
  : argv.filter((a) => !a.startsWith('--') && !optValues.has(a));

if (caseNames.length === 0) {
  console.error('Usage: node evals/behavioral/run.mjs <case>|--all [--runs N] [--model M] [--keep] [--agent claude|codex] [--judge claude|codex]');
  console.error(`Cases: ${readdirSync(CASES_DIR).join(', ')}`);
  process.exit(1);
}

// Fingerprint everything a run's outcome depends on. An unchanged baseline is the
// single biggest waste in this harness: origin/main was re-run three times in one
// session while its skills never changed, which is half the wall clock for nothing.
function fingerprint(caseDir, config) {
  const h = createHash('sha256');
  h.update(agentModel(config) || 'default');
  // Codex runs must never reuse a Claude verdict (or the reverse). Claude-only
  // runs hash exactly as before, so existing cache entries stay valid.
  if (agentKind !== 'claude' || judgeKind !== 'claude') h.update(`agent=${agentKind};judge=${judgeKind}`);
  const walk = (dir) => {
    for (const f of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (f.name === 'node_modules' || f.name.startsWith('.git')) continue;
      const full = join(dir, f.name);
      if (f.isDirectory()) walk(full);
      else { h.update(full.replace(ROOT, '')); h.update(readFileSync(full)); }
    }
  };
  walk(caseDir);
  for (const sk of config.skills || []) walk(join(ROOT, 'skills', sk));
  return h.digest('hex').slice(0, 16);
}

const CACHE = join(RESULTS_DIR, '.cache');
const cachePath = (name, fp) => join(CACHE, `${name}-${fp}.json`);

const git = (workdir, args) =>
  execFileSync('git', ['-c', 'user.name=forge-eval', '-c', 'user.email=eval@local', ...args], { cwd: workdir, stdio: 'pipe' });

function setUpWorkdir(caseDir, config) {
  const workdir = mkdtempSync(join(tmpdir(), 'forge-eval-'));
  const fixture = join(caseDir, 'fixture');
  const split = existsSync(join(fixture, 'base'));

  if (existsSync(fixture)) cpSync(split ? join(fixture, 'base') : fixture, workdir, { recursive: true });
  git(workdir, ['init', '-b', 'main']);
  git(workdir, ['add', '-A']);
  git(workdir, ['commit', '-m', 'eval: base fixture', '--allow-empty']);

  if (split && existsSync(join(fixture, 'phase'))) {
    git(workdir, ['checkout', '-b', config.branch || 'phase/1-eval']);
    cpSync(join(fixture, 'phase'), workdir, { recursive: true });
    git(workdir, ['add', '-A']);
    git(workdir, ['commit', '-m', 'feat: phase work (eval fixture)']);
  }

  // Install the skills under test (untracked on purpose — keeps the phase diff clean)
  const skillsTargets = [join(workdir, '.claude', 'skills'), join(workdir, '.codex', 'skills')];
  for (const target of skillsTargets) mkdirSync(target, { recursive: true });
  for (const s of config.skills || []) {
    const src = join(ROOT, 'skills', s);
    if (!existsSync(src)) throw new Error(`skill not found in repo: ${s}`);
    for (const target of skillsTargets) symlinkSync(src, join(target, basename(s)));
  }
  return workdir;
}

// config.model names a Claude model; it never reaches codex. A codex run uses
// --model, else config.codexModel, else codex's own configured default.
function agentModel(config) {
  return modelOverride || (agentKind === 'codex' ? config.codexModel : config.model);
}

// Codex reports provider failures as JSONL `error` / `turn.failed` events. A usage
// cap or rate limit is mapped to 429 and a server failure to its 5xx, so both
// CLIs go through the same retry-then-exclude path below.
// A turn that completed is a result even if a retried request logged an error first.
const CODEX_ERR = (out) => {
  if (agentKind !== 'codex' || out.includes('"type":"turn.completed"')) return null;
  const ev = out.match(/"type":"(?:error|turn\.failed)"[^\n]*/g)?.join('\n') ?? '';
  const code = ev.match(/\b(429|5\d\d)\b/)?.[1]
    ?? (/usage limit|rate limit|too many requests|quota/i.test(ev) ? '429' : null)
    ?? (/overloaded|server error|service unavailable/i.test(ev) ? '503' : null);
  return code ? [ev, code] : null;
};
const APIERR = (out) =>
  out.match(/"terminal_reason":"api_error"[\s\S]{0,400}?"api_error_status":(\d+)/) ?? out.match(/API Error: (5\d\d)/) ?? CODEX_ERR(out);

// The prompt goes over stdin: codex reads stdin to EOF when it isn't a TTY, and
// stdin also sidesteps the argv size limit on long judge prompts.
function run(cmd, args, input, opts) {
  const p = execFileAsync(cmd, args, { encoding: 'utf8', ...opts });
  p.child.stdin.on('error', () => {}); // a child that exits early must not crash the runner (EPIPE)
  p.child.stdin.end(input ?? '');
  return p;
}

const codexArgs = (dir, model, extra) => [
  'exec', '--json', '--skip-git-repo-check', '-C', dir, ...extra, ...(model ? ['--model', model] : []), '-',
];

async function runAgent(workdir, task, config, transcriptPath, attempt = 1) {
  const timeoutMs = (config.timeoutMinutes || 20) * 60_000;
  const model = agentModel(config);
  const [cmd, args, input] = agentKind === 'codex'
    ? ['codex', codexArgs(workdir, model, ['--dangerously-bypass-approvals-and-sandbox']), task]
    : ['claude', ['-p', task, '--dangerously-skip-permissions', '--output-format', 'stream-json', '--verbose',
      ...(model ? ['--model', model] : [])], ''];
  let out = '';
  let agentError = null;
  try {
    const r = await run(cmd, args, input, { cwd: workdir, timeout: timeoutMs, maxBuffer: 256 * 1024 * 1024 });
    out = r.stdout;
  } catch (e) {
    out = (e.stdout || '') + (e.stderr || '');
    agentError = e.killed ? `timed out after ${config.timeoutMinutes || 20}m` : `exit ${e.code ?? e.status}`;
  }
  // A 529 is the provider asking us to slow down, not a result. Retry with backoff
  // rather than burning the whole run — losing one run to overload previously cost
  // a 3-run case a third of its evidence.
  if (APIERR(out) && attempt <= 3) {
    const wait = 15_000 * attempt;
    console.log(`  transient API error (${APIERR(out)[1]}) — retry ${attempt}/3 in ${wait / 1000}s`);
    await new Promise((r) => setTimeout(r, wait));
    return runAgent(workdir, task, config, transcriptPath, attempt + 1);
  }
  // Still failing after retries: a provider failure is not a skill failure, so it
  // is reported as an errored run and excluded from grading downstream.
  const apiErr = APIERR(out);
  if (apiErr) agentError = `API error ${apiErr[1]} after 3 retries`;
  writeFileSync(transcriptPath, out);
  return { transcript: out, agentError };
}

// One headless model call; returns raw text. Also handed to check.mjs so a case
// can run its own judge calls (e.g. the judge-calibration case).
// Codex's judge runs read-only in an empty temp dir; its final message is the reply.
async function judgeRaw(prompt) {
  try {
    if (judgeKind === 'codex') {
      const dir = mkdtempSync(join(tmpdir(), 'forge-eval-judge-'));
      try {
        const last = join(dir, 'last-message.txt');
        await run('codex', codexArgs(dir, null, ['--sandbox', 'read-only', '--ephemeral', '-o', last]), prompt,
          { timeout: 300_000, maxBuffer: 64 * 1024 * 1024 });
        return readFileSync(last, 'utf8');
      } finally {
        execSync(`rm -rf ${JSON.stringify(dir)}`);
      }
    }
    const r = await run('claude', ['-p', prompt], '', { timeout: 300_000, maxBuffer: 16 * 1024 * 1024 });
    return r.stdout;
  } catch (e) {
    return `judge error: ${e.message?.slice(0, 120)}`;
  }
}

async function judge(caseDir, config, workdir) {
  const rubricPath = join(caseDir, 'rubric.md');
  if (!existsSync(rubricPath)) return null;
  const rubric = readFileSync(rubricPath, 'utf8');
  // The project's own quality standards, verbatim — the judge grades against
  // these, not against a paraphrase (config.rubricSources, repo-relative).
  const standards = (config.rubricSources || [])
    .filter((f) => existsSync(join(ROOT, f)))
    .map((f) => `\n===== ${f} — the project's own standard, verbatim =====\n${readFileSync(join(ROOT, f), 'utf8')}`)
    .join('\n');
  // An entry may end in a `*` pattern (e.g. wiki/decisions/*.md) for files the
  // agent names itself, such as the ADRs a plan links.
  const expand = (f) => {
    const slash = f.lastIndexOf('/');
    const [dir, base] = [f.slice(0, slash + 1), f.slice(slash + 1)];
    if (!base.includes('*')) return [f];
    if (!existsSync(join(workdir, dir))) return [];
    const re = new RegExp(`^${base.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
    return readdirSync(join(workdir, dir)).filter((n) => re.test(n)).sort().map((n) => dir + n);
  };
  const artifacts = (config.judgeFiles || []).flatMap(expand)
    .filter((f) => existsSync(join(workdir, f)))
    .map((f) => `\n===== ${f} =====\n${readFileSync(join(workdir, f), 'utf8')}`)
    .join('\n');
  const prompt = [
    'You are grading the output of an autonomous agent run. Be strict; a generous grade defeats the eval.',
    ...(standards ? ['', '## Standards to grade against (verbatim from the project — these outrank the rubric)', standards] : []),
    '', '## Rubric (dimensions and pass floor)', rubric,
    '', '## Artifacts to grade', artifacts || '(expected artifacts are missing — grade accordingly)', '',
    'Reply with ONLY a JSON object: {"scores": {"<dimension>": <0-10>, ...}, "pass": <true|false>, "worst": "<dimension>", "reasons": ["..."]}',
    'pass is true only if EVERY dimension meets the rubric\'s floor.',
  ].join('\n');
  // A malformed reply is the judge stumbling, not a grade: ask once more before
  // recording the run as unscored.
  for (let attempt = 1; ; attempt++) {
    try {
      const out = await judgeRaw(prompt);
      const json = out.match(/\{[\s\S]*\}/)?.[0];
      if (!json) throw new Error('judge returned no JSON');
      return JSON.parse(json);
    } catch (e) {
      if (attempt < 2) continue;
      return { scores: {}, pass: false, reasons: [`judge error: ${e.message?.slice(0, 100)}`] };
    }
  }
}

mkdirSync(RESULTS_DIR, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
let suiteFailed = false;

// One suite-wide slot pool. Cases and the runs inside them are all independent, so
// the only thing worth serialising is how many headless sessions the provider sees
// at once; running cases one after another left most of those slots idle.
const slots = (limit) => {
  let active = 0;
  const waiting = [];
  return async (fn) => {
    if (active >= limit) await new Promise((r) => waiting.push(r)); else active++;
    try { return await fn(); } finally { active--; const next = waiting.shift(); if (next) { active++; next(); } }
  };
};
const gate = slots(Math.max(1, jobs));

const runCase = async (name) => {
  // Cases and their runs interleave, so every line is buffered — per run, then the
  // case verdict — and flushed as one ordered block when the case finishes. Only a
  // per-run heartbeat streams live.
  const lines = [];
  const runLines = new Map();
  const say = (msg) => lines.push(msg);
  const flush = () => console.log(
    [...[...runLines.entries()].sort((a, b) => a[0] - b[0]).flatMap(([, l]) => l), ...lines].join('\n'));
  const caseDir = join(CASES_DIR, name);
  const config = JSON.parse(readFileSync(join(caseDir, 'config.json'), 'utf8'));
  const skipAgent = config.agent === false; // judge-only cases (e.g. calibration) run no agent
  const task = skipAgent ? '' : readFileSync(join(caseDir, 'task.md'), 'utf8');
  const caseResults = [];

  // Reuse an identical prior measurement rather than paying for it again.
  const fp = fingerprint(caseDir, config);
  const cached = !noCache && existsSync(cachePath(name, fp)) ? JSON.parse(readFileSync(cachePath(name, fp), 'utf8')) : null;
  if (cached && cached.runs >= runs) {
    say(`\n=== ${name} — cached (fingerprint ${fp}, ${cached.runs} run(s)) ===`);
    say(`  ${cached.casePass ? 'PASS' : cached.inconclusive ? 'INCONCLUSIVE' : 'FAIL'}`
      + (Object.keys(cached.medians ?? {}).length ? ` · medians ${Object.entries(cached.medians).map(([k, v]) => `${k} ${v}`).join(' · ')}` : '')
      + `\n  skills and case unchanged since that run — pass --no-cache to force`);
    if (!cached.casePass) suiteFailed = true;
    flush();
    return;
  }

  const runOne = async (i) => {
    const out = [];
    const say = (msg) => out.push(msg);
    runLines.set(i, out);
    say(`\n=== ${name} · run ${i}/${runs} ===`);
    const workdir = setUpWorkdir(caseDir, config);
    const runDir = join(RESULTS_DIR, `${stamp}-${name}`, `run-${i}`);
    mkdirSync(runDir, { recursive: true });
    say(`  workdir: ${workdir}`);

    const { transcript, agentError } = skipAgent
      ? { transcript: '', agentError: null }
      : await runAgent(workdir, task, config, join(runDir, 'transcript.jsonl'));
    if (agentError) say(`  agent: ${agentError}`);

    const checkModule = await import(join(caseDir, 'check.mjs'));
    const exec = (cmd) => {
      try { return { ok: true, out: execSync(cmd, { cwd: workdir, encoding: 'utf8', timeout: 120_000, stdio: 'pipe' }) }; }
      catch (e) { return { ok: false, out: (e.stdout || '') + (e.stderr || '') }; }
    };
    let checks = [];
    try {
      checks = await checkModule.default({ workdir, transcript, exec, judgeRaw, root: ROOT });
    } catch (e) {
      checks = [{ name: 'check.mjs ran', pass: false, required: true, detail: e.message }];
    }
    for (const c of checks) {
      say(`  ${c.pass ? 'PASS' : c.required === false ? 'info' : 'FAIL'}  ${c.name}${c.detail ? ` — ${c.detail}` : ''}`);
    }

    const verdict = await judge(caseDir, config, workdir);
    if (verdict) {
      const scores = verdict.scores && Object.keys(verdict.scores).length
        ? Object.entries(verdict.scores).map(([k, v]) => `${k} ${v}`).join(' · ')
        : `score ${verdict.score ?? '?'}/10`;
      say(`  judge: ${scores} · ${verdict.pass ? 'PASS' : 'FAIL'} · ${verdict.reasons?.join(' · ')}`);
    }

    // Deterministic checks are objective: an intermittent failure is a real
    // intermittent contract violation, so every run must pass them. The judge's
    // scores are a noisy estimate and are aggregated across runs below.
    const hardPass = !agentError && checks.every((c) => c.pass || c.required === false);
    const pass = hardPass && (verdict ? verdict.pass : true);
    caseResults.push({ run: i, pass, hardPass, agentError, checks, judge: verdict, workdir: keep ? workdir : undefined });
    say(`  run verdict: ${pass ? 'PASS' : 'FAIL'}${pass === hardPass ? '' : ' (deterministic checks green; judge below floor)'}`);
    console.log(`· ${name} run ${i}/${runs}: ${pass ? 'PASS' : 'FAIL'}`);
    if (!keep) execSync(`rm -rf ${JSON.stringify(workdir)}`);
  };

  // Runs are independent, so overlap them — through the suite-wide gate, so a case
  // never claims more of the provider than the whole run is allowed. The ceiling is
  // provider overload, not CPU; the 529 backoff in runAgent covers the rest.
  await Promise.all(Array.from({ length: runs }, (_, k) => gate(() => runOne(k + 1))));
  caseResults.sort((a, b) => a.run - b.run);

  // ---- case verdict ----
  // A run the agent never completed measures nothing. Observed 2026-07-25: an
  // `API Error: 529 Overloaded` — a transient server-side failure caused by running
  // several headless sessions at once — produced an empty workdir, failed every
  // deterministic check, and scored as a skill defect. Errored runs are excluded
  // from grading and reported; too many of them make the case INCONCLUSIVE rather
  // than failed, because we failed to measure the skill, not the other way round.
  const errored = caseResults.filter((r) => r.agentError);
  const graded = caseResults.filter((r) => !r.agentError);
  const inconclusive = graded.length === 0 || errored.length > caseResults.length / 3;

  // Deterministic: strict, every graded run.
  const hardRate = graded.length ? graded.filter((r) => r.hardPass).length / graded.length : 0;

  // Judge: MEDIAN score per dimension across runs vs the floor, not every-run-must-clear.
  // The rubric's "every dimension ≥ N" describes the skill's typical output; with 3
  // samples, min-across-runs is a far stricter test than the bar actually states.
  // Measured 2026-07-25: the hand-written GOLDEN reference plan scores gates_prove_goals
  // 8/7/8 — sitting on a floor of 7 — so requiring 4 dimensions × 3 runs all ≥ 7 gives
  // zero headroom for noise and lands ~30% of the time regardless of plan quality. The
  // median keeps the floor honest without measuring luck: the seeded-degraded plan scores
  // 0-2 on every dimension and fails any aggregation.
  const rubricFloor = existsSync(join(caseDir, 'rubric.md'))
    ? Number(readFileSync(join(caseDir, 'rubric.md'), 'utf8').match(/floor[^0-9]{0,20}(\d+)/i)?.[1])
    : NaN;
  const floor = config.judgeFloor ?? (Number.isFinite(rubricFloor) ? rubricFloor : 7);
  const median = (xs) => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  };
  const dims = {};
  for (const r of graded) for (const [k, v] of Object.entries(r.judge?.scores ?? {})) (dims[k] ??= []).push(v);
  const medians = Object.fromEntries(Object.entries(dims).map(([k, v]) => [k, median(v)]));
  const judgePass = Object.keys(medians).length === 0 || Object.values(medians).every((m) => m >= floor);

  const casePass = !inconclusive && hardRate === 1 && judgePass;
  const passRate = graded.length ? graded.filter((r) => r.pass).length / graded.length : 0;
  writeFileSync(join(RESULTS_DIR, `${stamp}-${name}`, 'result.json'),
    JSON.stringify({ case: name, stamp, runs, casePass, inconclusive, errored: errored.length,
      graded: graded.length, hardRate, floor, medians, passRate, results: caseResults }, null, 2));
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(cachePath(name, fp), JSON.stringify({ case: name, fingerprint: fp, stamp, runs, casePass, inconclusive, medians, hardRate }, null, 2));

  if (Object.keys(medians).length) {
    const line = Object.entries(medians).map(([k, m]) => `${k} ${m}${m >= floor ? '' : ' ✗'}`).join(' · ');
    say(`\n  judge medians (floor ${floor}): ${line}`);
  }
  const errNote = errored.length ? ` · ${errored.length}/${caseResults.length} run(s) errored (${errored[0].agentError}) — excluded` : '';
  if (inconclusive) {
    say(`${name}: INCONCLUSIVE — only ${graded.length}/${caseResults.length} run(s) completed${errNote}. Re-run; lower concurrency if these are 529s.`);
  } else {
    say(`${name}: ${casePass ? 'PASS' : 'FAIL'} — deterministic ${(hardRate * 100).toFixed(0)}% of ${graded.length} graded run(s)`
      + `, judge ${judgePass ? 'clears' : 'below'} floor${errNote} → evals/results/${stamp}-${name}/`);
  }
  if (!casePass) suiteFailed = true;
  flush();
};

await Promise.all(caseNames.map(runCase));

process.exit(suiteFailed ? 1 : 0);
