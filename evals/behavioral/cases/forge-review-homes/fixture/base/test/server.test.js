'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createServer } = require('../src/server');

async function withServer(fn) {
  const server = createServer();
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn(base);
  } finally {
    await new Promise((r) => server.close(r));
  }
}

const post = (url, body) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('GET /todos returns the shared order', () =>
  withServer(async (base) => {
    await post(`${base}/todos`, { title: 'later' });
    await post(`${base}/todos`, { title: 'soon', due: '2026-01-02' });
    const todos = await (await fetch(`${base}/todos`)).json();
    assert.deepStrictEqual(todos.map((t) => t.title), ['soon', 'later']);
  }));

test('a bad request is a 400 with a message', () =>
  withServer(async (base) => {
    const res = await post(`${base}/todos`, { title: '' });
    assert.strictEqual(res.status, 400);
    assert.match((await res.json()).error, /title/);
  }));
