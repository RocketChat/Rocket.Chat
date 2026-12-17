---
'@rocket.chat/meteor': patch
---

Fixes unhandled room history fetch failures so an error toast is displayed, the request queue does not stall, and transient failures remain retryable while permanent permission refusals do not trigger repeated requests
