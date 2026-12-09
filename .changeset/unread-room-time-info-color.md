---
'@rocket.chat/fuselage': minor
'@rocket.chat/meteor': patch
---

Shows the time of unread rooms in blue in the room list, so they stand out from the read ones. `ItemMeta` takes an `emphasis` variation: `info` gives the meta of a highlighted row the info font color instead of the title's, except on a selected row, where the title's color stays legible. `SidebarItemTimestamp` sets it; every other `ItemMeta` looks as before
