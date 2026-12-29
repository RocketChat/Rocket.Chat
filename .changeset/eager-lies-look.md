---
'@rocket.chat/meteor': patch
'@rocket.chat/ddp-client': patch
'@rocket.chat/models': patch
---

Fixes an issue where a user who signed in for the first time in two tabs or two devices at the same time got an error, and could lose the generated end-to-end encryption password.
