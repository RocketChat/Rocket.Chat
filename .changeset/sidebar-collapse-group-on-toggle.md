---
'@rocket.chat/fuselage': minor
---

Adds an `onToggle` prop to `SidebarCollapseGroup`, called with the new expanded state when the user opens or closes the group by click or keyboard. A group with `expanded` set reports the toggle and leaves the change to its parent.

### Breaking for npm consumers

- `onToggle` no longer takes the DOM `toggle` event handler; it receives the new expanded state instead.
