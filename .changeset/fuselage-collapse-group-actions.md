---
'@rocket.chat/fuselage': minor
---

`SidebarCollapseGroup` accepts a new `actions` prop, rendered right after the group title and outside the button that collapses the group, with the menu at the end of the header. Activating an action neither collapses nor expands the group. If a focused action disappears, focus moves to the group title.
