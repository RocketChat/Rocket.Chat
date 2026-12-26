---
'@rocket.chat/meteor': patch
---

Fixes end-to-end encryption loading forever, or looking ready with no key, when the keys of the user cannot be loaded, created or sent. It now reports the error and can start again.
