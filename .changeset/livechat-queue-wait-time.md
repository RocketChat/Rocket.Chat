---
'@rocket.chat/livechat': patch
---

Fixes estimated wait time calculation in Livechat queue alerts by adding `estimatedWaitTimeSeconds` to the current timestamp instead of overwriting the seconds field via `Date.prototype.setSeconds()`.
