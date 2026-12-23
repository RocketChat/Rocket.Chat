---
'@rocket.chat/models': patch
'@rocket.chat/meteor': patch
---

Adds database indexes for the presence cleanup of stale connections, for syncing a room's updated messages, and for listing omnichannel conversations by open, on-hold and closed state. On large workspaces the first start after upgrading builds an index on the messages collection.
