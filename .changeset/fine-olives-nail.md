---
'@rocket.chat/meteor': patch
---

Fixes the two-factor email "Resend" toast showing `[object Object]` when the server refuses the request, for example after too many resends in one minute. The REST rate limit message also no longer starts with an extra "Error,".
