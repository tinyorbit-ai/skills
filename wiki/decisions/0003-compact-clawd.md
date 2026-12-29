# 0003 — Give Clawd the first two rows

## Context
The unified pane omitted every portrait below its size cutoff. A minimized widget still drew the entire session board. The compact view needed a portrait without taking more rows.

## Decision
Share the first two lines between Clawd and the most important state. Use the existing portrait at a small size on desktop and a hand-pixelled miniature using the same palette and encoding in the terminal. A desktop widget is a read-only glance. For inline and small panes, keep questions and agent actions handy. Put history and the full session board behind More.

## Why
Claude Code may ignore widget presses. Its inline frame fits its contents and has a separate preferred row count. The first view should work without interacting. Keep the existing identity, shortcuts and model budget.

## Alternatives
Lowering the existing cutoff still spends seven terminal rows on a portrait. A text-only summary loses the character. Another pane would split the shortcuts again.

## Consequences
The user can expand for full text. Compact art must be tested separately on both surfaces. A resized pane must retire any painting from the previous layout.
