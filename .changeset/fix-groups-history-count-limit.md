---
'@rocket.chat/meteor': patch
'@rocket.chat/rest-typings': patch
---

Fixes `groups.history` returning more messages than the workspace maximum page size when `count` is larger than it, as `channels.history` and `dm.history` already prevent.
