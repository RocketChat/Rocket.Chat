---
'@rocket.chat/meteor': patch
---

Fixes the two-factor email "Resend" toast showing `[object Object]` when the server refuses the request, for example after too many resends in one minute.
