# HUD

`/hud` opens one Claude Code pane for your agents and the current conversation. Pick a member of the pixel crew to see its trail and controls. Pending approvals and questions come first. Answers, links, jobs and next steps follow.

![Nine compact states and six extra agent poses](../crew.gif)

## Install or upgrade

Install `hud` from the [marketplace](../README.md). If you have the retired `agent-atc`, disable it first with `claude plugin disable agent-atc@tinyorbit`. Use the marketplace name shown by `claude plugin list` for local installs.

```sh
claude plugin install hud@tinyorbit
```

For an existing HUD installation, update the marketplace and the plugin. Configure `reader`, `band`, `model`, `motion` and `autoOpen` in `/plugin configure hud@tinyorbit`. The reader is opt-in. Restart Claude Code. The old agent-atc session board stays with that plugin.

For a checkout, run `claude --plugin-dir "$PWD/mods/hud"` from the repository root. Enable just one copy at a time.

## Controls

- Esc returns the keyboard to the prompt. `/hud close` hides the pane.
- `/hud clear` empties session items. The agents, their histories and your selection stay put.
- With agents present, 1–9 select agents and `a` answers the first question. With no agents, 1–9 answer questions. Tab reaches every control. Use `b` to leave a selection, `m` for more results and `n` for the next step when available.
- A question or pending approval appears under **Needs you**. Pick the agent to inspect it. Approval still happens in Claude Code’s own permission dialog.

- **Message** sends text to the picked agent. A finished agent is resumed with it, so you can ask a follow-up.
- **Stop** stops a running background agent or teammate (`TaskStop`, with the teammate's own id).
- **Quiet** means running with no tool call for 90s. It is usually stuck on a permission prompt or a long command.
- The status line shows `hud: N running` whenever any are running. A `waiting` agent (on its own background work, a plan approval or a child agent) counts as running; an `idle` teammate doesn't.

## Compact view

Inline panes and docks under 40 columns or 16 rows share two lines between Clawd and the latest update. The first open question has answer and done buttons. Up to three active agents appear below. Agents waiting for approval get priority and keep their original numbers.

Clawd looks around at rest, types while working alone, watches a monitor when agents run and shows a ringing clock when you need to respond. The portrait uses six columns and two rows. A single row or fewer than 14 columns leaves room for just a small face.

A code review brings up the lime Lizard and its moving magnifying glass. HUD recognises `/lizard`, `/review`, `/code-review` and `/forge-review` skill calls and the same reviewer assignments as the full pane. An active reviewer takes priority in a mixed crew. Pick a different agent to follow it instead. Questions and approvals still take priority. Clawd returns when the review ends.

Press `m` to open the full board or fold it again. The button reads **More** or **+** on very narrow terminals. Pick an agent for the latest step and controls. Press `b` to return. Finished agents stay under **More**.

A minimized desktop widget shows only the portrait and status. Restore the pane for controls. The question band above the prompt stays one line.

## Pixel crew

Pick a portrait on desktop or its numbered label in a terminal to see that agent’s trail. The same number selects the same agent in the tree. Selected agents and pending approvals get seats first.

Clawd keeps the same face across roles. A keyboard, monitor or small sprout shows the job in progress. A green lizard with a magnifying glass reviews code. HUD uses the agent type, name, an explicit review assignment or a successful Lizard skill call. Roles never change the recipient of a message.

Coffee appears after a tool has run for 20 seconds. The book appears while the reader works. Pending questions and approvals, completed tasks and failures have distinct states. Set `motion` to `off` for still portraits. Art uses existing events and adds no model calls.

### Animation support

The marketplace includes all 15 animations. The compact header selects nine states. The full crew adds coffee, sleep, search, tests, design and replies. The desktop widget uses SVG. Compact terminals use six columns by two rows of PNG frames. If a terminal refuses images, HUD uses animated text for the rest of that pane. Reopen the pane to retry. The full terminal strip uses block characters.

Text mode works inside tmux without changing passthrough. Two colours per cell keep the eyes dark and omit the white highlights. Set `motion` to `off` for still art.

The [sheet](../hud-sprites.png) and [frame index](../hud-sprites.json) use 48 × 32 pixels per frame at 15 fps. The [build instructions](../README.md#pixel-crew) are for contributors. You can install the plugin without running a build.

## Session items

- **Needs you:** every question Claude asked that you haven't answered. A question dialog
  you closed lands here too. `answer` puts the question in your prompt box. `done` drops it.
  A question you answer in your next message clears itself, in any words, and so does one
  the reply moves past. One left open through two more turns drops off. A question you
  answered or marked `done` can't come back when a later reply repeats it.
- **Answers:** each question you asked, with the reply's answer in one line. One the reply
  skipped shows as `Not answered yet.` and is checked again each turn until it is answered.
- **Resources:** every pull request, issue, file, local URL, deploy and published page the
  session handed you, newest first. Kept for the whole session, no repeats: the same file
  with or without `:line`, or a URL with or without its trailing `/`, is one entry. A terminal opens them on a
  click. The desktop app opens `https` links, and copies anything else on a press. A link
  the reader labelled in its own words shows its host beside it.
- **Running:** background shells the main loop started and that have not ended.
- **Heads-up:** what the last reply says was not done, not verified, or needs watching.
  Under those, `Did you know?` lines: things a reply revealed about the work that are not
  obvious, such as how a part really behaves or a handy command. The last three stay up.
- **Next:** the one next step the last reply proposed.

When the pane is closed, a one-row band above the prompt shows the first open question and the count. It disappears when there are no questions.

## How it gets its content

With `reader` enabled, when a turn of the main conversation ends, a small model (`haiku` by default) reads what
you wrote that turn and Claude's final reply, and returns the session items as JSON. It
runs after the turn has ended, so you never wait on it. Reads run one at a time, in turn
order. One read is about 1–3k tokens.
A few things need no model: a closed question dialog, a background shell, and the URL
`gh pr create` or `gh issue create` printed.

- The reader sees the **final reply** of a turn, not the text between tool calls.
- If the read fails, the HUD says so and keeps the URLs it can find in the reply itself.
  What you wrote that turn goes to the next read, and so do the words of an interrupted turn.
- A question dialog you answer goes to the reader as your words, so the reply's own
  wording of that question closes too.
- A `-p` run or an SDK worker draws nowhere, so nothing is read there and it costs nothing.
- The HUD lives in the session's state. `/clear` empties it.

The full terminal pane has a strip of colour at the top. While Claude works
or the turn is being read its colours run through the full ring and the mark beside the
title spins; at rest it is still. `motion: always` adds a slow drift at rest.

## Settings

| Setting | Default | What it does |
|---|---|---|
| `reader` | off | Read completed main turns for questions, answers, links, notes and the next step. |
| `model` | `haiku` | The model that reads each turn: an alias or a full model id. |
| `autoOpen` | off | Opens the pane by itself when an agent starts or the reader finds its first item. Wide terminals only (144+ columns). Closing it yourself keeps it closed until `/hud`. |
| `band` | on | The one-row band above the prompt while a question waits. Off leaves the pane only. |
| `motion` | `working` | With `working`, Clawd glances once at rest and moves during activity and pending questions. With `always`, the glance repeats and the banner drifts. Use `off` for still portraits and a still banner. |

[Art credits](NOTICE) · [Marketplace instructions](../README.md)
