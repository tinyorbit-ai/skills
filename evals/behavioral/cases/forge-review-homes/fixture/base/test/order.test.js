'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { orderTodos } = require('../src/order');

const t = (id, extra = {}) => ({ id, title: `t${id}`, done: false, due: null, priority: 0, ...extra });

test('open first, then earliest due, then highest priority', () => {
  const todos = [
    t(1, { done: true, due: '2026-01-01' }),
    t(2, { due: '2026-03-01' }),
    t(3, { due: '2026-02-01', priority: 1 }),
    t(4, { due: '2026-02-01', priority: 3 }),
    t(5),
  ];
  assert.deepStrictEqual(orderTodos(todos).map((x) => x.id), [4, 3, 2, 5, 1]);
});

test('ties keep creation order', () => {
  const todos = [t(9, { title: 'apples' }), t(2, { title: 'zinc' }), t(5, { title: 'milk' })];
  assert.deepStrictEqual(orderTodos(todos).map((x) => x.id), [2, 5, 9]);
});
