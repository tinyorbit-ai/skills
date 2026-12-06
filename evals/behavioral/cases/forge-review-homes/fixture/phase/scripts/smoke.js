'use strict';
// Phase gate: drives the real server over HTTP and prints what a user would see.
const { createServer } = require('../src/server');

const post = (url, body) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function main() {
  const server = createServer();
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await post(`${base}/todos`, { title: 'Water plants' });
    await post(`${base}/todos`, { title: 'Pay rent', due: '2026-01-01', priority: 3 });
    await post(`${base}/todos`, { title: 'Buy stamps' });
    const todos = await (await fetch(`${base}/todos`)).json();
    console.log(`first: ${todos[0].title}`);
    if (todos[0].title !== 'Pay rent') throw new Error('order is wrong');

    await post(`${base}/todos/1/tags`, { tag: 'home' });
    await post(`${base}/todos/2/tags`, { tag: 'errands' });
    await post(`${base}/todos/3/tags`, { tag: 'errands' });
    const tags = await (await fetch(`${base}/tags`)).text();
    console.log(`tags: ${tags.split('\n')[0]}`);
    if (tags.split('\n')[0] !== '#errands (2)') throw new Error('tag summary is wrong');

    const page = await fetch(`${base}/offline.html`);
    if (page.status !== 200) throw new Error(`offline page is ${page.status}`);
    console.log('smoke ok');
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error(`smoke failed: ${err.message}`);
  process.exit(1);
});
