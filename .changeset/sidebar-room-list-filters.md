---
'@rocket.chat/meteor': minor
'@rocket.chat/i18n': minor
---

Adds filters over the sidebar's room list: the "Unread", "Mentions" and "Drafts" pills narrow the list to the rooms that are unread, that mention the user by name (in the room or in a thread) or that hold an unsent message, and each says how many rooms it keeps. A pill that is off shows its icon and count, with its name as a tooltip, and the one in effect shows its name too, so the row takes one line in every language. One filter applies at a time and pressing it again lists every room; while one is on, collapsed groups open, the groups' activity filters are lifted and groups with no match are left out, as in a search by name. The filter lasts while the list is on screen and is not saved.
