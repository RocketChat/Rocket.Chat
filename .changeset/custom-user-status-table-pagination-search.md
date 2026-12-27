---
'@rocket.chat/meteor': patch
---

Fixes `CustomUserStatusTable` pagination being stuck on page 1, double-escaping regex characters in search queries, and not resetting pagination on filter or sort changes.
