---
'@rocket.chat/fuselage': minor
'@rocket.chat/meteor': patch
---

Shows the time of unread rooms in blue in the room list, so they stand out from the read ones. `SidebarItemTimestamp` draws the time itself instead of rendering an `ItemMeta`: on a highlighted row it takes the info font color, except on a selected row, where it takes the title's color, which stays legible there. Its element no longer has the `rcx-item__meta` class. `ItemMeta` is unchanged
