---
'@rocket.chat/meteor': patch
---

Fixes outgoing webhooks dropping all event payload data for `roomCreated`, `roomArchived`, `roomJoined`, `roomLeft`, and `userCreated` events when no `message` (or `room`) is present.
