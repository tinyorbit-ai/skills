# Brief — todo

> Locked. (Eval fixture.)

## The ask

"A small todo app for me: the most urgent thing is always on top, the same on every
screen. Tags so I can group errands. And I want to see and tick off my list on the
train with no signal."

**What:** a zero-dependency Node server with a web page. Todos with due dates,
priorities, lists, steps, reminders, comments, archive, search and undo (built in
phases 1–2). Phase 3 adds tags and an offline view.

**The order:** open before done; earliest due date first (no due date last); then
highest priority; ties keep creation order. Every screen shows this order.

**Who & when:** me, on my laptop and my phone's browser.

**Constraints:** Node ≥ 20, zero runtime dependencies, no build step.

**Non-goals:** multiple users, sync conflict resolution, native apps.
