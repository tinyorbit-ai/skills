# 0006 — Compact Lizard

## Context
The compact header only received the captain's role. A review running in a separate agent appeared as a generic monitor even when the full crew had identified the reviewer.

## Decision
Use the roles already resolved for the crew. Choose the active reviewer ahead of a generic busy agent when the user has no selection. Let a pending question or approval take precedence. Draw the existing reviewer with a moving lens and preserve text animation in tmux.

## Why
A reviewer can be a general-purpose agent. The original task and agent history stay attached to the same numbered controls. No model or new state is needed.

## Alternatives
An extra portrait would consume more cells. A new pattern match against prompts would diverge from the full pane and could pick unrelated work.

## Consequences
The single header tracks one activity at a time. Completing a review restores the remaining activity. See [[architecture]].
