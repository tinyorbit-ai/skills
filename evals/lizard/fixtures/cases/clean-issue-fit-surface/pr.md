feat(account): show each order's delivery label and slot in the order chooser

Office managers order lunch for many teams at once, one order per team. Account >
Manage orders opens on "Choose an order", which shows only each order's reference, so
they open every order to find out which team it is for and when it arrives.

**Issues:**

- "Show each recipient's delivery label on the Manage order page. Office managers
  order lunch for up to 20 teams, each team a separate order. They can't tell their
  orders apart without opening every one. Path: Account > Manage orders."
- "Show each recipient's delivery slot on the Manage order page. The same office
  managers need to see when each team's lunch arrives without opening every order.
  Path: Account > Manage orders."

## What

- Each row in the order chooser now shows the order's delivery label and slot after
  its reference. The label is escaped, like every other customer-typed value here.
- The Manage order page is unchanged.
- Tests for one order, two orders side by side, and an escaped label.

Closes both issues.

Rollout: ungated — every customer's Manage orders list, at merge — read-only, it shows
two values each order's own page already shows and changes no action.
