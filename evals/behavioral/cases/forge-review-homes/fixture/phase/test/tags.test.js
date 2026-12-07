'use strict';
const test = require('node:test');
const assert = require('node:assert');
const store = require('../src/store');

test('tags are normalised, deduplicated and undoable', () => {
  const db = store.createDb();
  const a = store.createTodo(db, { title: 'Milk' });
  store.addTag(db, a.id, ' #Errands ');
  store.addTag(db, a.id, 'errands');
  assert.deepStrictEqual(store.getTodo(db, a.id).tags, ['errands']);
  assert.throws(() => store.addTag(db, a.id, 'two words'), /tag must be/);
  store.undo(db);
  assert.deepStrictEqual(store.getTodo(db, a.id).tags, []);
});

test('the summary counts open todos per tag, busiest first', () => {
  const db = store.createDb();
  const a = store.createTodo(db, { title: 'Milk' });
  const b = store.createTodo(db, { title: 'Stamps' });
  const c = store.createTodo(db, { title: 'Hoover' });
  store.addTag(db, a.id, 'errands');
  store.addTag(db, b.id, 'errands');
  store.addTag(db, c.id, 'home');
  store.completeTodo(db, c.id);
  assert.strictEqual(store.tagSummary(db), '#errands (2)');
  assert.deepStrictEqual(store.todosWithTag(db, 'errands').map((t) => t.id), [a.id, b.id]);
  store.removeTag(db, a.id, 'errands');
  assert.strictEqual(store.tagSummary(db), '#errands (1)');
});
