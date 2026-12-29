# Pixel crew for Claude Code

## The ask
Make it easy to tell who is working, who is reviewing and who needs a decision. Show agents and session items in one pane with a single command, `/hud`.

## Who and when
During parallel work, a developer needs to find a reviewer, inspect the latest tool call and message the right agent quickly. Keep the numbered controls and show a lime Lizard for code reviews.

## Smallest useful version
The full crew has a portrait strip and a selectable agent tree. Compact mode shares two rows between the portrait and the latest status. A pending question or approval takes priority. The closed pane has a one-line question band.

## Constraints
Use Claude Code’s native controls and keyboard navigation. Provide a portable renderer for every installation. The public build includes new animations of the supplied portrait and Lizard reviewer. It must work without any private assets or setup. The reader is opt-in. The artwork makes no model calls.

## Human evidence
Check whether someone can spot and message the correct reviewer in a mixed crew. Test the narrow terminal, a minimized widget and the full pane separately.

## Non-goals
No guessed completion percentages, injected prompts, separate app or second crew plugin.

## Shape chosen
The shared pane in [[decisions/0002-unified-crew]] became the single HUD in [[decisions/0004-hud]]. See [[decisions/0005-terminal-scenes]] and [[decisions/0006-compact-lizard]] for the compact renderer.
