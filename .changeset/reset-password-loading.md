---
'@rocket.chat/meteor': patch
'@rocket.chat/ui-registration': patch
---

Fixes the password reset submit button becoming enabled before the request completes, preventing duplicate submissions while the request is pending.