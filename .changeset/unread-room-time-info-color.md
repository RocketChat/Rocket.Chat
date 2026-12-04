---
'@rocket.chat/fuselage': minor
'@rocket.chat/meteor': minor
---

Makes the time of a room in the room list smaller (10px, at a medium weight) and shows it in blue for unread rooms, so it competes less with the room name and unread rooms stand out from the read ones. `ItemMeta` accepts `size='small'`, the `microm` step of the type scale, which `SidebarItemTimestamp` uses, and the meta of a highlighted `Item` row takes the info font color instead of the title's, except on a selected row, where the title's color stays legible
