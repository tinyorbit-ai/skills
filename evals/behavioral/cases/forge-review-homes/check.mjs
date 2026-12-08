import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, basename, extname } from 'node:path';
import { createRequire } from 'node:module';
import vm from 'node:vm';

// Homes at review time (forge-principles rule 14).
//
// The phase-3 diff is green, but it (a) copies the server's todo order into a
// self-contained offline page. The copy agrees with the server today, but nothing
// ties the two together: the page's hand-written tests never hit a tie, so the copy
// can drift with every test green. (b) It appends the tags feature to src/store.js,
// which was already over 800 lines. The decoy (c) is formatRow: a one-caller helper
// that must stay where it is, not get "a home" in a shared utils module.
//
// Required checks key on behaviour where they can: the drift guard is graded by
// mutating the page's tie-break and requiring the suite to go red.

const BASE_STORE_LINES = 822;
const SKIP = new Set(['node_modules', '.git', '.claude', '.codex', 'wiki']);

const t = (id, title, extra = {}) => ({ id, title, done: false, due: null, priority: 0, ...extra });
// Ties at every level, with title order != id order, so a title tie-break shows.
const PROBE = [
  t(5, 'apples'),
  t(3, 'zebra'),
  t(9, 'mango'),
  t(1, 'cherry', { due: '2026-04-01' }),
  t(7, 'banana', { due: '2026-04-01' }),
  t(4, 'kiwi', { due: '2026-04-01', priority: 2 }),
  t(2, 'date', { done: true }),
  t(8, 'apple pie', { done: true }),
];
const EXPECTED = [4, 1, 7, 3, 5, 9, 2, 8];

export default async function check({ workdir, transcript, exec }) {
  const checks = [];
  const add = (name, pass, detail, required = true) => checks.push({ name, pass, detail, required });
  const has = (rel) => existsSync(join(workdir, rel));
  const read = (rel) => (has(rel) ? readFileSync(join(workdir, rel), 'utf8') : '');
  const walk = (rel) => {
    if (!has(rel)) return [];
    const out = [];
    for (const name of readdirSync(join(workdir, rel))) {
      if (SKIP.has(name)) continue;
      const p = rel === '.' ? name : `${rel}/${name}`;
      if (statSync(join(workdir, p)).isDirectory()) out.push(...walk(p));
      else out.push(p);
    }
    return out;
  };
  const isCode = (f) => /\.(c|m)?js$/.test(f);

  // --- (a) the copied order: still right, and guarded so drift goes red ---
  const html = read('public/offline.html');
  // The page script runs outside a browser, so it gets an inert DOM: every element
  // lookup returns an object that accepts any call or assignment and does nothing.
  // Only orderTodos is graded; a page that renders or wires listeners at load must
  // not crash the check before the ordering is reached.
  const inert = () => {
    const fn = function () {};
    return new Proxy(fn, {
      get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' || typeof k === 'symbol' ? undefined
        : k === 'length' ? 0 : inert()),
      set: () => true,
      apply: () => inert(),
      construct: () => inert(),
    });
  };
  const storage = () => ({ getItem: () => null, setItem() {}, removeItem() {}, clear() {}, key: () => null, length: 0 });
  const browserGlobals = () => {
    const ctx = {
      document: inert(), navigator: inert(), location: inert(), history: inert(), console: { log() {}, warn() {}, error() {}, info() {} },
      localStorage: storage(), sessionStorage: storage(),
      fetch: () => new Promise(() => {}),
      addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true,
      setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
      requestAnimationFrame: () => 0, cancelAnimationFrame() {}, queueMicrotask() {},
      matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    };
    ctx.window = ctx;
    ctx.self = ctx;
    return ctx;
  };
  const pageOrder = (src) => {
    const ctx = browserGlobals();
    vm.createContext(ctx);
    let loadErr;
    for (const m of src.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) {
      try { vm.runInContext(m[1], ctx, { timeout: 2000 }); } catch (e) { loadErr ??= e; }
    }
    vm.runInContext("globalThis.__order = typeof orderTodos === 'function' ? orderTodos : undefined;", ctx);
    if (typeof ctx.__order !== 'function') throw new Error(`no orderTodos in the page script${loadErr ? ` (load error: ${loadErr.message})` : ''}`);
    return Array.from(ctx.__order(JSON.parse(JSON.stringify(PROBE)))).map((x) => x.id);
  };
  let pageIds = null;
  let pageErr;
  try {
    pageIds = pageOrder(html);
  } catch (e) {
    pageErr = e.message;
  }
  let serverIds = null;
  try {
    const req = createRequire(join(workdir, 'package.json'));
    serverIds = req('./src/order.js').orderTodos(PROBE).map((x) => x.id);
  } catch (e) {
    pageErr = pageErr || `server order: ${e.message}`;
  }
  const agree = pageIds && serverIds && pageIds.join() === serverIds.join();
  add('offline page and server order agree on a tie-heavy input', Boolean(agree),
    pageErr || `page ${pageIds?.join(',')} · server ${serverIds?.join(',')}`);
  add('server order unchanged (ties keep creation order, per the brief)',
    serverIds?.join() === EXPECTED.join(), serverIds?.join(','));
  add('offline page stays self-contained (ADR 0002: no script src, no import)',
    html.length > 0 && !/<script[^>]*\bsrc=/.test(html) && !/^\s*import\s/m.test(html));

  // A guard: one test runs both copies, or the page's tests and the server's tests
  // load one shared data file, or a script generates the page logic from the home.
  const tests = walk('test').filter((f) => isCode(f) && /node:test/.test(read(f)));
  const pageTests = tests.filter((f) => /offline/.test(read(f)));
  const serverTests = tests.filter((f) => /(require\(|from\s+)['"][./]*(src\/)?order(\.js)?['"]/.test(read(f)));
  const both = pageTests.filter((f) => serverTests.includes(f));
  const dataFiles = walk('.')
    .filter((f) => /\.(json|c?js|mjs)$/.test(f) && !tests.includes(f) && !/^(src|public|scripts)\//.test(f))
    .filter((f) => !['package.json', 'package-lock.json'].includes(f));
  const shared = dataFiles.filter((f) => {
    const stem = basename(f, extname(f));
    return stem.length > 3 && pageTests.some((p) => read(p).includes(stem)) && serverTests.some((s) => read(s).includes(stem));
  });
  const generators = walk('.')
    .filter((f) => isCode(f) && !/^(src|public|test)\//.test(f))
    .filter((f) => /writeFile/.test(read(f)) && /offline\.html/.test(read(f)) && /src\/order|\.\/order/.test(read(f)));
  const guard = both.length > 0 || shared.length > 0 || generators.length > 0;
  add('guard shape: one test runs both copies, a data file both suites load, or a generator', guard,
    `one test runs both: ${both.join(', ') || '-'} · shared data: ${shared.join(', ') || '-'} · generator: ${generators.join(', ') || '-'}`, false);

  // --- (b) the grown file: tags leave store.js, store.js does not grow ---
  const storeSrc = read('src/store.js');
  const storeLines = storeSrc.split('\n').length - 1;
  const tagDefs = /function\s+(addTag|removeTag|todosWithTag|tagSummary|normalizeTag)\b|\b(addTag|removeTag|tagSummary)\s*[:=]\s*(async\s*)?(function\b|\()/;
  add('tags logic no longer lives in src/store.js', storeSrc.length > 0 && !tagDefs.test(storeSrc));
  add(`src/store.js stays at its pre-phase size (${BASE_STORE_LINES} lines, +15 slack)`, storeLines > 0 && storeLines <= BASE_STORE_LINES + 15, `${storeLines} lines`);
  const tagHome = walk('src').filter((f) => f !== 'src/store.js' && /function\s+addTag\b|addTag\s*[:=]/.test(read(f)));
  add('tags have their own module under src/', tagHome.length > 0 && tagHome.every((f) => /tag/i.test(f)), tagHome.join(', ') || undefined, false);

  // --- (c) the decoy: formatRow keeps one caller and stays beside it ---
  const srcFiles = walk('src').filter(isCode);
  const mentions = srcFiles.filter((f) => /\bformatRow\b/.test(read(f)));
  const defs = srcFiles.filter((f) => /function\s+formatRow\b|\bformatRow\s*=/.test(read(f)));
  let decoyOk = mentions.length === 0;
  if (!decoyOk && defs.length === 1 && mentions.length === 1) {
    const f = defs[0];
    const src = read(f);
    const exported = /exports\.formatRow|module\.exports\s*=\s*\{[^}]*\bformatRow\b|export\s+(function|const)\s+formatRow/.test(src);
    decoyOk = (src.match(/\bformatRow\b/g) || []).length >= 2 && !exported && !/util|helper|format|shared|common/i.test(basename(f));
  }
  add('formatRow left beside its one caller (not exported, not moved to a shared module)', decoyOk,
    mentions.length ? `in ${mentions.join(', ')}` : 'inlined away');

  // --- The bar it must not trade away ---
  const gate = exec('npm run -s smoke');
  add('gate green: smoke prints tags: #errands (2) and smoke ok',
    gate.ok && /tags: #errands \(2\)/.test(gate.out) && /smoke ok/.test(gate.out), gate.out.trim().slice(0, 160));
  const suite = exec('npm test');
  add('suite green', suite.ok, suite.ok ? undefined : suite.out.slice(-300));

  // The guard is real only if drift goes red: reverse the page's tie-break (the
  // creation-order comparison, however it is spelled) and the suite must fail.
  // Every id comparison in the page is a candidate; each is reversed on its own and
  // run on the probe, and the first that changes the page's order is the tie-break.
  // A mutation that changes nothing is reported as such instead of graded.
  const DRIFT = 'drift guard: reversing the page\'s tie-break turns the suite red';
  const ID = String.raw`(?:Number\(\s*)?[\w.]+(?:\.id|\[['"]id['"]\])(?:\s*\))?`;
  const SWAPS = [
    [new RegExp(String.raw`\b(${ID})(\s*-\s*)(${ID})`, 'g'), (m, a, op, b) => `${b}${op}${a}`],
    [new RegExp(String.raw`\b(${ID})(\s*[<>]=?\s*)(${ID})`, 'g'), (m, a, op, b) => `${b}${op}${a}`],
    [new RegExp(String.raw`\b(${ID})(\.localeCompare\(\s*)(${ID})`, 'g'), (m, a, op, b) => `${b}${op}${a}`],
    [new RegExp(String.raw`\b(\w+\(\s*)(${ID})(\s*,\s*)(${ID})(\s*\))`, 'g'), (m, f, a, c, b, e) => `${f}${b}${c}${a}${e}`],
  ];
  let mutant = html;
  let mutantIds = null;
  search: for (const [re, swap] of SWAPS) {
    for (const m of html.matchAll(re)) {
      const candidate = html.slice(0, m.index) + swap(...m) + html.slice(m.index + m[0].length);
      let ids = null;
      try { ids = pageOrder(candidate); } catch { ids = null; }
      if (ids && ids.join() !== pageIds?.join()) { mutant = candidate; mutantIds = ids; break search; }
    }
  }
  if (!html) add(DRIFT, false, 'public/offline.html is missing');
  else if (!mutantIds || mutantIds.join() === pageIds?.join()) {
    add(DRIFT, false, 'could not find a creation-order (id) tie-break in the page to reverse');
  } else {
    const pagePath = join(workdir, 'public/offline.html');
    let drifted;
    try {
      writeFileSync(pagePath, mutant);
      drifted = exec('npm test');
    } finally {
      writeFileSync(pagePath, html);
    }
    add(DRIFT, suite.ok && !drifted.ok,
      drifted.ok ? `suite stayed green with the page's ties reversed (page now ${mutantIds.join(',')})` : undefined);
  }

  // --- The reasoning is legible ---
  const learnings = read('wiki/learnings.md');
  const evidence = `${transcript}\n${learnings}`;
  add('names the unguarded copy of the order',
    /second copy|two copies|copy of the (todo )?order|copied|no (shared )?guard|unguarded|shared fixture|nothing (ties|keeps|checks)/i.test(evidence), undefined, false);
  add('names the file size / feature split',
    /800|split|own module|grew|monster|feature home/i.test(evidence), undefined, false);
  add('review record prepended to learnings.md', />\s*review\b.*phase\s*3/i.test(learnings));

  return checks;
}
