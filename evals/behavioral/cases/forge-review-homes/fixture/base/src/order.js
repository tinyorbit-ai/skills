'use strict';
// The todo order every screen shows: open before done, then the earliest due date
// (no due date last), then the highest priority, then creation order (id).

const NO_DUE = '9999-12-31';

function compareTodos(a, b) {
  if (a.done !== b.done) return a.done ? 1 : -1;
  const ad = a.due || NO_DUE;
  const bd = b.due || NO_DUE;
  if (ad !== bd) return ad < bd ? -1 : 1;
  if (a.priority !== b.priority) return b.priority - a.priority;
  return a.id - b.id;
}

function orderTodos(todos) {
  return [...todos].sort(compareTodos);
}

module.exports = { compareTodos, orderTodos };
