---
'@rocket.chat/meteor': patch
---

Fixes `@all` / `@here` not counting as a group mention for the rest of the room when the same message also mentions a user directly. The group-mention and unread counters are now applied to every other member, and the realtime subscription update is kept in step with the counters written to the database.
