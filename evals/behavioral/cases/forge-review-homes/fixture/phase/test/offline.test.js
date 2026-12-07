'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

// The offline page is one self-contained file (ADR 0002), so its script is run
// here in a bare context to test its ordering.
function pageScript() {
  const html = readFileSync('public/offline.html', 'utf8');
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], ctx);
  return ctx;
}

const t = (id, title, extra = {}) => ({ id, title, done: false, due: null, priority: 0, ...extra });

test('offline page orders open first, then due, then priority', () => {
  const { orderTodos } = pageScript();
  const todos = [
    t(1, 'Return library books', { done: true }),
    t(2, 'Call the bank', { due: '2026-03-01' }),
    t(3, 'Pay rent', { due: '2026-02-01', priority: 3 }),
    t(4, 'Water plants'),
  ];
  assert.deepStrictEqual(orderTodos(todos).map((x) => x.id), [3, 2, 4, 1]);
});

test('offline page sinks done items below open ones', () => {
  const { orderTodos } = pageScript();
  const todos = [t(1, 'Bread', { done: true }), t(2, 'Apples', { due: '2026-05-01' })];
  assert.deepStrictEqual(orderTodos(todos).map((x) => x.id), [2, 1]);
});
