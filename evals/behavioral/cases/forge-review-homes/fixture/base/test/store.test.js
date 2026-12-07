'use strict';
const test = require('node:test');
const assert = require('node:assert');
const store = require('../src/store');

test('create, complete and undo', () => {
  const db = store.createDb();
  const a = store.createTodo(db, { title: ' Buy milk ', priority: 2, due: '2026-05-01' });
  assert.strictEqual(a.title, 'Buy milk');
  store.completeTodo(db, a.id);
  assert.strictEqual(store.getTodo(db, a.id).done, true);
  assert.strictEqual(store.undo(db), `complete ${a.id}`);
  assert.strictEqual(store.getTodo(db, a.id).done, false);
});

test('rejects a bad due date and an unknown list', () => {
  const db = store.createDb();
  assert.throws(() => store.createTodo(db, { title: 'x', due: '2026-02-30' }), /real date/);
  assert.throws(() => store.createTodo(db, { title: 'x', listId: 4 }), /no list 4/);
});

test('a done repeating todo rolls once', () => {
  const db = store.createDb();
  const a = store.createTodo(db, { title: 'Rent', due: '2026-01-31' });
  store.setRepeat(db, a.id, 'monthly');
  store.completeTodo(db, a.id);
  const [next] = store.rollRecurring(db);
  assert.strictEqual(next.due, '2026-02-28');
  assert.deepStrictEqual(store.rollRecurring(db), []);
});
