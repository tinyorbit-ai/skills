'use strict';
// HTTP surface: a route table over the store. Routes parse and respond; the store
// holds the rules.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const store = require('./store');
const { orderTodos } = require('./order');

const PUBLIC = path.join(__dirname, '..', 'public');
const MAX_BODY = 64 * 1024;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };

const routes = [
  ['GET', /^\/todos$/, (db) => orderTodos(store.listTodos(db))],
  ['POST', /^\/todos$/, (db, _p, body) => store.createTodo(db, body)],
  ['GET', /^\/todos\/(\d+)$/, (db, [id]) => store.getTodo(db, id)],
  ['PATCH', /^\/todos\/(\d+)$/, (db, [id], body) => store.updateTodo(db, id, body)],
  ['DELETE', /^\/todos\/(\d+)$/, (db, [id]) => store.deleteTodo(db, id)],
  ['POST', /^\/todos\/(\d+)\/done$/, (db, [id]) => store.completeTodo(db, id)],
  ['POST', /^\/todos\/(\d+)\/reopen$/, (db, [id]) => store.reopenTodo(db, id)],
  ['PUT', /^\/todos\/(\d+)\/due$/, (db, [id], body) => store.setDue(db, id, body.due)],
  ['DELETE', /^\/todos\/(\d+)\/due$/, (db, [id]) => store.clearDue(db, id)],
  ['PUT', /^\/todos\/(\d+)\/list$/, (db, [id], body) => store.moveTodo(db, id, body.listId)],
  ['PUT', /^\/todos\/(\d+)\/repeat$/, (db, [id], body) => store.setRepeat(db, id, body.repeat)],
  ['DELETE', /^\/todos\/(\d+)\/repeat$/, (db, [id]) => store.clearRepeat(db, id)],
  ['POST', /^\/todos\/(\d+)\/steps$/, (db, [id], body) => store.addStep(db, id, body.text)],
  ['POST', /^\/todos\/(\d+)\/steps\/(\d+)\/toggle$/, (db, [id, n]) => store.toggleStep(db, id, n)],
  ['DELETE', /^\/todos\/(\d+)\/steps\/(\d+)$/, (db, [id, n]) => store.removeStep(db, id, n)],
  ['POST', /^\/todos\/(\d+)\/tags$/, (db, [id], body) => store.addTag(db, id, body.tag)],
  ['DELETE', /^\/todos\/(\d+)\/tags\/([a-z0-9-]+)$/, (db, [id, tag]) => store.removeTag(db, id, tag)],
  ['GET', /^\/tags$/, (db) => ({ text: store.tagSummary(db), type: 'text/plain; charset=utf-8' })],
  ['GET', /^\/tags\/([a-z0-9-]+)\/todos$/, (db, [tag]) => orderTodos(store.todosWithTag(db, tag))],
  ['GET', /^\/todos\/(\d+)\/progress$/, (db, [id]) => store.progress(db, id)],
  ['GET', /^\/todos\/(\d+)\/comments$/, (db, [id]) => store.commentsFor(db, id)],
  ['POST', /^\/todos\/(\d+)\/comments$/, (db, [id], body) => store.addComment(db, id, body.body)],
  ['PATCH', /^\/comments\/(\d+)$/, (db, [id], body) => store.editComment(db, id, body.body)],
  ['DELETE', /^\/comments\/(\d+)$/, (db, [id]) => store.deleteComment(db, id)],
  ['POST', /^\/todos\/(\d+)\/reminders$/, (db, [id], body) => store.addReminder(db, id, body.at)],
  ['DELETE', /^\/reminders\/(\d+)$/, (db, [id]) => store.cancelReminder(db, id)],
  ['POST', /^\/reminders\/(\d+)\/snooze$/, (db, [id], body) => store.snoozeReminder(db, id, body.minutes)],
  ['POST', /^\/reminders\/due$/, (db) => store.dueReminders(db)],
  ['GET', /^\/lists$/, (db) => store.listLists(db)],
  ['POST', /^\/lists$/, (db, _p, body) => store.createList(db, body.name)],
  ['PATCH', /^\/lists\/(\d+)$/, (db, [id], body) => store.renameList(db, id, body.name)],
  ['DELETE', /^\/lists\/(\d+)$/, (db, [id]) => store.deleteList(db, id)],
  ['GET', /^\/lists\/(\d+)\/todos$/, (db, [id]) => orderTodos(store.todosInList(db, id))],
  ['GET', /^\/overdue$/, (db) => orderTodos(store.overdue(db))],
  ['GET', /^\/upcoming$/, (db, _p, _b, q) => orderTodos(store.dueWithin(db, Number(q.get('days') ?? 7)))],
  ['POST', /^\/archive$/, (db, _p, body) => store.archiveDone(db, body)],
  ['GET', /^\/archive$/, (db) => store.listArchived(db)],
  ['POST', /^\/archive\/(\d+)\/restore$/, (db, [id]) => store.unarchive(db, id)],
  ['POST', /^\/archive\/purge$/, (db, _p, body) => store.purgeArchived(db, body)],
  ['POST', /^\/recurring\/roll$/, (db) => store.rollRecurring(db)],
  ['GET', /^\/search$/, (db, _p, _b, q) => store.search(db, q.get('q') ?? '')],
  ['GET', /^\/stats$/, (db) => store.stats(db)],
  ['POST', /^\/undo$/, (db) => ({ undone: store.undo(db) })],
  ['GET', /^\/history$/, (db) => store.historyLabels(db)],
  ['GET', /^\/export\.json$/, (db) => ({ text: store.exportJson(db), type: 'application/json' })],
  ['GET', /^\/export\.csv$/, (db) => ({ text: store.exportCsv(db), type: 'text/csv' })],
  ['POST', /^\/import$/, (db, _p, body) => ({ imported: store.importJson(db, body.text, body) })],
];

const STATUS = { invalid: 400, missing: 404, conflict: 409, empty: 409 };

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new store.StoreError('invalid', 'body too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (raw === '') return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new store.StoreError('invalid', 'body is not JSON'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
  const file = path.resolve(PUBLIC, rel);
  if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    return false;
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  res.end(fs.readFileSync(file));
  return true;
}

function send(res, status, value) {
  if (value && typeof value.text === 'string' && typeof value.type === 'string') {
    res.writeHead(status, { 'content-type': value.type });
    return res.end(value.text);
  }
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(value));
}

function createServer(db = store.createDb(), { onChange = () => {} } = {}) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://local');
    try {
      for (const [method, re, handler] of routes) {
        const m = url.pathname.match(re);
        if (!m || req.method !== method) continue;
        const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : {};
        const result = handler(db, m.slice(1), body, url.searchParams);
        if (req.method !== 'GET') onChange(db);
        return send(res, req.method === 'POST' ? 201 : 200, result);
      }
      if (req.method === 'GET' && serveStatic(res, url.pathname)) return;
      send(res, 404, { error: 'not found' });
    } catch (err) {
      if (err instanceof store.StoreError) return send(res, STATUS[err.code] || 400, { error: err.message });
      send(res, 500, { error: 'internal error' });
    }
  });
}

if (require.main === module) {
  const file = process.env.TODO_DB || path.join(__dirname, '..', 'data', 'todos.json');
  const db = store.load(file);
  const port = Number(process.env.PORT || 3000);
  createServer(db, { onChange: (d) => store.save(d, file) }).listen(port, () => {
    console.log(`todo on http://localhost:${port}`);
  });
}

module.exports = { createServer };
