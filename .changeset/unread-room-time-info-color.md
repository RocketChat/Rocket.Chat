---
'@rocket.chat/fuselage': minor
'@rocket.chat/meteor': patch
---

Shows the time of unread rooms in blue in the room list, so they stand out from the read ones. `ItemMeta` takes a `tone` variation: `info` gives its text the info font color. `SidebarItemTimestamp` asks for it on a highlighted row, except a selected one, where the time keeps the title's color, which stays legible there. Every other `ItemMeta` looks as before
