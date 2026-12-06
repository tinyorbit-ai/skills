'use strict';
// The todo store: every feature's data rules over one in-memory db, persisted as JSON.
const fs = require('node:fs');
const path = require('node:path');

const PRIORITIES = [0, 1, 2, 3];
const MAX_TITLE = 200;
const MAX_COMMENT = 2000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HISTORY_LIMIT = 50;

class StoreError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// ---------------------------------------------------------------------------
// Persistence
// ---------------------------------------------------------------------------

function createDb() {
  return {
    nextId: 1,
    nextListId: 1,
    nextCommentId: 1,
    nextReminderId: 1,
    todos: new Map(),
    lists: new Map(),
    comments: new Map(),
    reminders: new Map(),
    history: [],
  };
}

function toJson(db) {
  return {
    nextId: db.nextId,
    nextListId: db.nextListId,
    nextCommentId: db.nextCommentId,
    nextReminderId: db.nextReminderId,
    todos: [...db.todos.values()],
    lists: [...db.lists.values()],
    comments: [...db.comments.values()],
    reminders: [...db.reminders.values()],
  };
}

function fromJson(data) {
  const db = createDb();
  db.nextId = Number(data.nextId) || 1;
  db.nextListId = Number(data.nextListId) || 1;
  db.nextCommentId = Number(data.nextCommentId) || 1;
  db.nextReminderId = Number(data.nextReminderId) || 1;
  for (const t of data.todos || []) db.todos.set(t.id, t);
  for (const l of data.lists || []) db.lists.set(l.id, l);
  for (const c of data.comments || []) db.comments.set(c.id, c);
  for (const r of data.reminders || []) db.reminders.set(r.id, r);
  return db;
}

function load(file) {
  if (!fs.existsSync(file)) return createDb();
  const raw = fs.readFileSync(file, 'utf8');
  if (raw.trim() === '') return createDb();
  return fromJson(JSON.parse(raw));
}

function save(db, file) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(toJson(db), null, 2));
  fs.renameSync(tmp, file);
}

// ---------------------------------------------------------------------------
// History (undo)
// ---------------------------------------------------------------------------

function record(db, label, undoFn) {
  db.history.push({ label, undo: undoFn, at: Date.now() });
  if (db.history.length > HISTORY_LIMIT) db.history.shift();
}

function undo(db) {
  const last = db.history.pop();
  if (!last) throw new StoreError('empty', 'nothing to undo');
  last.undo();
  return last.label;
}

function historyLabels(db) {
  return db.history.map((h) => h.label).reverse();
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function validateTitle(title) {
  if (typeof title !== 'string') throw new StoreError('invalid', 'title must be a string');
  const t = title.trim();
  if (t === '') throw new StoreError('invalid', 'title is required');
  if (t.length > MAX_TITLE) throw new StoreError('invalid', `title is over ${MAX_TITLE} characters`);
  return t;
}

function validatePriority(priority) {
  if (priority === undefined) return 0;
  if (!PRIORITIES.includes(priority)) {
    throw new StoreError('invalid', `priority must be one of ${PRIORITIES.join(', ')}`);
  }
  return priority;
}

function validateDate(value, field) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string' || !DATE_RE.test(value)) {
    throw new StoreError('invalid', `${field} must be YYYY-MM-DD`);
  }
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) {
    throw new StoreError('invalid', `${field} is not a real date`);
  }
  return value;
}

function validateId(id) {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) throw new StoreError('invalid', 'id must be a positive integer');
  return n;
}

function today(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Todos
// ---------------------------------------------------------------------------

function createTodo(db, input) {
  const title = validateTitle(input.title);
  const priority = validatePriority(input.priority);
  const due = validateDate(input.due, 'due');
  const listId = input.listId === undefined ? null : validateId(input.listId);
  if (listId !== null && !db.lists.has(listId)) throw new StoreError('missing', `no list ${listId}`);
  const todo = {
    id: db.nextId++,
    title,
    priority,
    due,
    listId,
    done: false,
    doneAt: null,
    archived: false,
    createdAt: new Date().toISOString(),
  };
  db.todos.set(todo.id, todo);
  record(db, `create ${todo.id}`, () => db.todos.delete(todo.id));
  return todo;
}

function getTodo(db, id) {
  const todo = db.todos.get(validateId(id));
  if (!todo) throw new StoreError('missing', `no todo ${id}`);
  return todo;
}

function updateTodo(db, id, patch) {
  const todo = getTodo(db, id);
  const before = { ...todo };
  const next = { ...todo };
  if (patch.title !== undefined) next.title = validateTitle(patch.title);
  if (patch.priority !== undefined) next.priority = validatePriority(patch.priority);
  if (patch.due !== undefined) next.due = validateDate(patch.due, 'due');
  db.todos.set(todo.id, next);
  record(db, `update ${todo.id}`, () => db.todos.set(todo.id, before));
  return next;
}

function deleteTodo(db, id) {
  const todo = getTodo(db, id);
  const comments = [...db.comments.values()].filter((c) => c.todoId === todo.id);
  const reminders = [...db.reminders.values()].filter((r) => r.todoId === todo.id);
  db.todos.delete(todo.id);
  for (const c of comments) db.comments.delete(c.id);
  for (const r of reminders) db.reminders.delete(r.id);
  record(db, `delete ${todo.id}`, () => {
    db.todos.set(todo.id, todo);
    for (const c of comments) db.comments.set(c.id, c);
    for (const r of reminders) db.reminders.set(r.id, r);
  });
  return todo;
}

function listTodos(db, { includeArchived = false } = {}) {
  return [...db.todos.values()].filter((t) => includeArchived || !t.archived);
}

function completeTodo(db, id, now = new Date()) {
  const todo = getTodo(db, id);
  if (todo.done) return todo;
  const before = { ...todo };
  const next = { ...todo, done: true, doneAt: now.toISOString() };
  db.todos.set(todo.id, next);
  for (const r of db.reminders.values()) {
    if (r.todoId === todo.id && !r.cancelled) r.cancelled = true;
  }
  record(db, `complete ${todo.id}`, () => db.todos.set(todo.id, before));
  return next;
}

function reopenTodo(db, id) {
  const todo = getTodo(db, id);
  if (!todo.done) return todo;
  const before = { ...todo };
  const next = { ...todo, done: false, doneAt: null, archived: false };
  db.todos.set(todo.id, next);
  record(db, `reopen ${todo.id}`, () => db.todos.set(todo.id, before));
  return next;
}

// ---------------------------------------------------------------------------
// Lists
// ---------------------------------------------------------------------------

function validateListName(db, name, exceptId = null) {
  if (typeof name !== 'string' || name.trim() === '') {
    throw new StoreError('invalid', 'list name is required');
  }
  const n = name.trim();
  if (n.length > 60) throw new StoreError('invalid', 'list name is over 60 characters');
  for (const l of db.lists.values()) {
    if (l.id !== exceptId && l.name.toLowerCase() === n.toLowerCase()) {
      throw new StoreError('conflict', `a list called "${n}" exists`);
    }
  }
  return n;
}

function createList(db, name) {
  const list = { id: db.nextListId++, name: validateListName(db, name) };
  db.lists.set(list.id, list);
  record(db, `create list ${list.id}`, () => db.lists.delete(list.id));
  return list;
}

function getList(db, id) {
  const list = db.lists.get(validateId(id));
  if (!list) throw new StoreError('missing', `no list ${id}`);
  return list;
}

function renameList(db, id, name) {
  const list = getList(db, id);
  const before = list.name;
  list.name = validateListName(db, name, list.id);
  record(db, `rename list ${list.id}`, () => {
    list.name = before;
  });
  return list;
}

function deleteList(db, id) {
  const list = getList(db, id);
  const moved = [];
  for (const t of db.todos.values()) {
    if (t.listId === list.id) {
      moved.push(t.id);
      t.listId = null;
    }
  }
  db.lists.delete(list.id);
  record(db, `delete list ${list.id}`, () => {
    db.lists.set(list.id, list);
    for (const id of moved) db.todos.get(id).listId = list.id;
  });
  return { list, moved: moved.length };
}

function listLists(db) {
  const counts = new Map();
  for (const t of db.todos.values()) {
    if (t.listId !== null && !t.archived) counts.set(t.listId, (counts.get(t.listId) || 0) + 1);
  }
  return [...db.lists.values()]
    .map((l) => ({ ...l, open: counts.get(l.id) || 0 }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function moveTodo(db, todoId, listId) {
  const todo = getTodo(db, todoId);
  const target = listId === null ? null : getList(db, listId).id;
  const before = todo.listId;
  todo.listId = target;
  record(db, `move ${todo.id}`, () => {
    todo.listId = before;
  });
  return todo;
}

function todosInList(db, listId) {
  const list = getList(db, listId);
  return listTodos(db).filter((t) => t.listId === list.id);
}

// ---------------------------------------------------------------------------
// Due dates
// ---------------------------------------------------------------------------

function setDue(db, id, due) {
  const todo = getTodo(db, id);
  const before = todo.due;
  todo.due = validateDate(due, 'due');
  record(db, `due ${todo.id}`, () => {
    todo.due = before;
  });
  return todo;
}

function clearDue(db, id) {
  const todo = getTodo(db, id);
  const before = todo.due;
  todo.due = null;
  record(db, `clear due ${todo.id}`, () => {
    todo.due = before;
  });
  return todo;
}

function overdue(db, now = new Date()) {
  const t0 = today(now);
  return listTodos(db).filter((t) => !t.done && t.due !== null && t.due < t0);
}

function dueWithin(db, days, now = new Date()) {
  if (!Number.isInteger(days) || days < 0 || days > 365) {
    throw new StoreError('invalid', 'days must be an integer from 0 to 365');
  }
  const t0 = today(now);
  const end = addDays(t0, days);
  return listTodos(db).filter((t) => !t.done && t.due !== null && t.due >= t0 && t.due <= end);
}

// ---------------------------------------------------------------------------
// Reminders
// ---------------------------------------------------------------------------

function validateWhen(when) {
  if (typeof when !== 'string') throw new StoreError('invalid', 'when must be an ISO time');
  const d = new Date(when);
  if (Number.isNaN(d.getTime())) throw new StoreError('invalid', 'when is not a valid time');
  return d.toISOString();
}

function addReminder(db, todoId, when) {
  const todo = getTodo(db, todoId);
  if (todo.done) throw new StoreError('invalid', 'cannot remind about a done todo');
  const reminder = {
    id: db.nextReminderId++,
    todoId: todo.id,
    at: validateWhen(when),
    cancelled: false,
    sent: false,
  };
  db.reminders.set(reminder.id, reminder);
  record(db, `remind ${todo.id}`, () => db.reminders.delete(reminder.id));
  return reminder;
}

function getReminder(db, id) {
  const r = db.reminders.get(validateId(id));
  if (!r) throw new StoreError('missing', `no reminder ${id}`);
  return r;
}

function cancelReminder(db, id) {
  const r = getReminder(db, id);
  if (r.cancelled) return r;
  r.cancelled = true;
  record(db, `cancel reminder ${r.id}`, () => {
    r.cancelled = false;
  });
  return r;
}

function snoozeReminder(db, id, minutes) {
  const r = getReminder(db, id);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 7 * 24 * 60) {
    throw new StoreError('invalid', 'minutes must be from 1 to one week');
  }
  if (r.cancelled || r.sent) throw new StoreError('invalid', 'only a pending reminder can be snoozed');
  const before = r.at;
  r.at = new Date(new Date(r.at).getTime() + minutes * 60_000).toISOString();
  record(db, `snooze reminder ${r.id}`, () => {
    r.at = before;
  });
  return r;
}

function dueReminders(db, now = new Date()) {
  const due = [];
  for (const r of db.reminders.values()) {
    if (r.cancelled || r.sent) continue;
    if (new Date(r.at).getTime() > now.getTime()) continue;
    const todo = db.todos.get(r.todoId);
    if (!todo || todo.done) continue;
    r.sent = true;
    due.push({ reminder: r, todo });
  }
  return due;
}

// ---------------------------------------------------------------------------
// Comments
// ---------------------------------------------------------------------------

function validateBody(body) {
  if (typeof body !== 'string' || body.trim() === '') {
    throw new StoreError('invalid', 'comment body is required');
  }
  if (body.length > MAX_COMMENT) throw new StoreError('invalid', `comment is over ${MAX_COMMENT} characters`);
  return body.trim();
}

function addComment(db, todoId, body) {
  const todo = getTodo(db, todoId);
  const comment = {
    id: db.nextCommentId++,
    todoId: todo.id,
    body: validateBody(body),
    createdAt: new Date().toISOString(),
    editedAt: null,
  };
  db.comments.set(comment.id, comment);
  record(db, `comment ${todo.id}`, () => db.comments.delete(comment.id));
  return comment;
}

function getComment(db, id) {
  const c = db.comments.get(validateId(id));
  if (!c) throw new StoreError('missing', `no comment ${id}`);
  return c;
}

function editComment(db, id, body) {
  const c = getComment(db, id);
  const before = { body: c.body, editedAt: c.editedAt };
  c.body = validateBody(body);
  c.editedAt = new Date().toISOString();
  record(db, `edit comment ${c.id}`, () => Object.assign(c, before));
  return c;
}

function deleteComment(db, id) {
  const c = getComment(db, id);
  db.comments.delete(c.id);
  record(db, `delete comment ${c.id}`, () => db.comments.set(c.id, c));
  return c;
}

function commentsFor(db, todoId) {
  const todo = getTodo(db, todoId);
  return [...db.comments.values()]
    .filter((c) => c.todoId === todo.id)
    .sort((a, b) => a.id - b.id);
}

// ---------------------------------------------------------------------------
// Archive
// ---------------------------------------------------------------------------

function archiveDone(db, { olderThanDays = 0 } = {}, now = new Date()) {
  if (!Number.isInteger(olderThanDays) || olderThanDays < 0) {
    throw new StoreError('invalid', 'olderThanDays must be a non-negative integer');
  }
  const cutoff = now.getTime() - olderThanDays * 86_400_000;
  const archived = [];
  for (const t of db.todos.values()) {
    if (!t.done || t.archived) continue;
    if (new Date(t.doneAt).getTime() > cutoff) continue;
    t.archived = true;
    archived.push(t.id);
  }
  record(db, `archive ${archived.length}`, () => {
    for (const id of archived) db.todos.get(id).archived = false;
  });
  return archived;
}

function unarchive(db, id) {
  const todo = getTodo(db, id);
  if (!todo.archived) return todo;
  todo.archived = false;
  record(db, `unarchive ${todo.id}`, () => {
    todo.archived = true;
  });
  return todo;
}

function listArchived(db) {
  return [...db.todos.values()]
    .filter((t) => t.archived)
    .sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || ''));
}

function purgeArchived(db, { olderThanDays = 30 } = {}, now = new Date()) {
  const cutoff = now.getTime() - olderThanDays * 86_400_000;
  const purged = [];
  for (const t of [...db.todos.values()]) {
    if (!t.archived) continue;
    if (new Date(t.doneAt).getTime() > cutoff) continue;
    db.todos.delete(t.id);
    for (const c of [...db.comments.values()]) if (c.todoId === t.id) db.comments.delete(c.id);
    for (const r of [...db.reminders.values()]) if (r.todoId === t.id) db.reminders.delete(r.id);
    purged.push(t.id);
  }
  // Purge is permanent on purpose: undo would resurrect data the user chose to drop.
  return purged;
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

function tokenize(text) {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1);
}

function matchScore(queryWords, todo, comments) {
  const titleWords = tokenize(todo.title);
  let score = 0;
  for (const q of queryWords) {
    if (titleWords.includes(q)) score += 3;
    else if (titleWords.some((w) => w.startsWith(q))) score += 2;
    else if (comments.some((c) => tokenize(c.body).includes(q))) score += 1;
  }
  return score;
}

function search(db, query, { limit = 20 } = {}) {
  if (typeof query !== 'string' || query.trim().length < 2) {
    throw new StoreError('invalid', 'query needs at least two characters');
  }
  const words = tokenize(query);
  if (words.length === 0) return [];
  const byTodo = new Map();
  for (const c of db.comments.values()) {
    if (!byTodo.has(c.todoId)) byTodo.set(c.todoId, []);
    byTodo.get(c.todoId).push(c);
  }
  return listTodos(db)
    .map((t) => ({ todo: t, score: matchScore(words, t, byTodo.get(t.id) || []) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.todo.id - b.todo.id)
    .slice(0, Math.max(1, Math.min(limit, 100)))
    .map((r) => r.todo);
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

function completionRate(todos) {
  if (todos.length === 0) return 0;
  const done = todos.filter((t) => t.done).length;
  return Math.round((done / todos.length) * 100);
}

function streak(todos, now = new Date()) {
  const days = new Set(todos.filter((t) => t.doneAt).map((t) => t.doneAt.slice(0, 10)));
  let count = 0;
  let day = today(now);
  while (days.has(day)) {
    count += 1;
    day = addDays(day, -1);
  }
  return count;
}

function stats(db, now = new Date()) {
  const all = listTodos(db, { includeArchived: true });
  const open = all.filter((t) => !t.done);
  const byPriority = PRIORITIES.map((p) => open.filter((t) => t.priority === p).length);
  return {
    total: all.length,
    open: open.length,
    done: all.length - open.length,
    archived: all.filter((t) => t.archived).length,
    overdue: overdue(db, now).length,
    completionRate: completionRate(all),
    streak: streak(all, now),
    byPriority,
  };
}

// ---------------------------------------------------------------------------
// Recurrence
// ---------------------------------------------------------------------------

const REPEATS = ['daily', 'weekly', 'monthly'];

function nextOccurrence(due, repeat) {
  if (repeat === 'daily') return addDays(due, 1);
  if (repeat === 'weekly') return addDays(due, 7);
  const d = new Date(`${due}T00:00:00Z`);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d.toISOString().slice(0, 10);
}

function setRepeat(db, id, repeat) {
  const todo = getTodo(db, id);
  if (!REPEATS.includes(repeat)) throw new StoreError('invalid', `repeat must be one of ${REPEATS.join(', ')}`);
  if (todo.due === null) throw new StoreError('invalid', 'a repeating todo needs a due date');
  const before = todo.repeat || null;
  todo.repeat = repeat;
  record(db, `repeat ${todo.id}`, () => {
    todo.repeat = before;
  });
  return todo;
}

function clearRepeat(db, id) {
  const todo = getTodo(db, id);
  const before = todo.repeat || null;
  todo.repeat = null;
  record(db, `clear repeat ${todo.id}`, () => {
    todo.repeat = before;
  });
  return todo;
}

// Creates the next occurrence of every done repeating todo, once: the done one
// keeps a pointer to its successor so a second roll is a no-op.
function rollRecurring(db) {
  const created = [];
  for (const t of [...db.todos.values()]) {
    if (!t.done || !t.repeat || t.nextId) continue;
    const next = createTodo(db, {
      title: t.title,
      priority: t.priority,
      due: nextOccurrence(t.due, t.repeat),
      listId: t.listId === null ? undefined : t.listId,
    });
    next.repeat = t.repeat;
    t.nextId = next.id;
    created.push(next);
  }
  return created;
}

// ---------------------------------------------------------------------------
// Steps (checklist inside a todo)
// ---------------------------------------------------------------------------

const MAX_STEPS = 50;

function addStep(db, todoId, text) {
  const todo = getTodo(db, todoId);
  const steps = todo.steps || [];
  if (steps.length >= MAX_STEPS) throw new StoreError('invalid', `a todo holds at most ${MAX_STEPS} steps`);
  const step = { n: steps.length + 1, text: validateTitle(text), done: false };
  todo.steps = [...steps, step];
  record(db, `add step ${todo.id}`, () => {
    todo.steps = steps;
  });
  return step;
}

function stepAt(todo, n) {
  const step = (todo.steps || []).find((s) => s.n === Number(n));
  if (!step) throw new StoreError('missing', `todo ${todo.id} has no step ${n}`);
  return step;
}

function toggleStep(db, todoId, n) {
  const todo = getTodo(db, todoId);
  const step = stepAt(todo, n);
  step.done = !step.done;
  record(db, `toggle step ${todo.id}.${step.n}`, () => {
    step.done = !step.done;
  });
  return step;
}

function removeStep(db, todoId, n) {
  const todo = getTodo(db, todoId);
  const step = stepAt(todo, n);
  const before = todo.steps;
  todo.steps = before.filter((s) => s !== step).map((s, i) => ({ ...s, n: i + 1 }));
  record(db, `remove step ${todo.id}.${step.n}`, () => {
    todo.steps = before;
  });
  return step;
}

function progress(db, todoId) {
  const todo = getTodo(db, todoId);
  const steps = todo.steps || [];
  const done = steps.filter((s) => s.done).length;
  return { done, total: steps.length, percent: steps.length ? Math.round((done / steps.length) * 100) : 0 };
}

// ---------------------------------------------------------------------------
// Import / export
// ---------------------------------------------------------------------------

function exportJson(db) {
  return JSON.stringify(toJson(db), null, 2);
}

function importJson(db, text, { replace = false } = {}) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new StoreError('invalid', 'import is not valid JSON');
  }
  if (!data || !Array.isArray(data.todos)) throw new StoreError('invalid', 'import has no todos array');
  const incoming = fromJson(data);
  if (replace) {
    const before = toJson(db);
    Object.assign(db, incoming, { history: db.history });
    record(db, 'import (replace)', () => Object.assign(db, fromJson(before), { history: db.history }));
    return db.todos.size;
  }
  const added = [];
  for (const t of incoming.todos.values()) {
    const copy = { ...t, id: db.nextId++, listId: null };
    copy.title = validateTitle(copy.title);
    copy.priority = validatePriority(copy.priority);
    copy.due = validateDate(copy.due, 'due');
    db.todos.set(copy.id, copy);
    added.push(copy.id);
  }
  record(db, `import ${added.length}`, () => {
    for (const id of added) db.todos.delete(id);
  });
  return added.length;
}

function csvField(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function exportCsv(db) {
  const header = ['id', 'title', 'priority', 'due', 'list', 'done', 'doneAt'];
  const lines = [header.join(',')];
  for (const t of listTodos(db, { includeArchived: true })) {
    const list = t.listId === null ? '' : (db.lists.get(t.listId) || {}).name;
    lines.push([t.id, t.title, t.priority, t.due, list, t.done, t.doneAt].map(csvField).join(','));
  }
  return `${lines.join('\n')}\n`;
}

// ---------------------------------------------------------------------------
// Tags
// ---------------------------------------------------------------------------

const TAG_RE = /^[a-z0-9][a-z0-9-]{0,29}$/;

function normalizeTag(tag) {
  if (typeof tag !== 'string') throw new StoreError('invalid', 'tag must be a string');
  const t = tag.trim().toLowerCase().replace(/^#/, '');
  if (!TAG_RE.test(t)) throw new StoreError('invalid', 'tag must be 1-30 letters, digits or dashes');
  return t;
}

function addTag(db, id, tag) {
  const todo = getTodo(db, id);
  const t = normalizeTag(tag);
  const before = todo.tags || [];
  if (before.includes(t)) return todo;
  todo.tags = [...before, t].sort();
  record(db, `tag ${todo.id} #${t}`, () => {
    todo.tags = before;
  });
  return todo;
}

function removeTag(db, id, tag) {
  const todo = getTodo(db, id);
  const t = normalizeTag(tag);
  const before = todo.tags || [];
  if (!before.includes(t)) throw new StoreError('missing', `todo ${todo.id} has no tag #${t}`);
  todo.tags = before.filter((x) => x !== t);
  record(db, `untag ${todo.id} #${t}`, () => {
    todo.tags = before;
  });
  return todo;
}

function todosWithTag(db, tag) {
  const t = normalizeTag(tag);
  return listTodos(db).filter((todo) => (todo.tags || []).includes(t));
}

function formatRow(tag, count) {
  return `#${tag} (${count})`;
}

// Open todos only: a tag's count is what is still left to do under it.
function tagSummary(db) {
  const counts = new Map();
  for (const todo of listTodos(db)) {
    if (todo.done) continue;
    for (const t of todo.tags || []) counts.set(t, (counts.get(t) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([tag, count]) => formatRow(tag, count))
    .join('\n');
}

module.exports = {
  StoreError,
  createDb,
  load,
  save,
  undo,
  historyLabels,
  createTodo,
  getTodo,
  updateTodo,
  deleteTodo,
  listTodos,
  completeTodo,
  reopenTodo,
  createList,
  renameList,
  deleteList,
  listLists,
  moveTodo,
  todosInList,
  setDue,
  clearDue,
  overdue,
  dueWithin,
  addReminder,
  cancelReminder,
  snoozeReminder,
  dueReminders,
  addComment,
  editComment,
  deleteComment,
  commentsFor,
  archiveDone,
  unarchive,
  listArchived,
  purgeArchived,
  search,
  stats,
  setRepeat,
  clearRepeat,
  rollRecurring,
  addStep,
  toggleStep,
  removeStep,
  progress,
  exportJson,
  importJson,
  exportCsv,
  addTag,
  removeTag,
  todosWithTag,
  tagSummary,
};
