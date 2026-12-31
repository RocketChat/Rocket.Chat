---
'@rocket.chat/meteor': patch
---

Fixes a fresh install showing the "Unique ID change detected" prompt after its first restart, by generating the deployment fingerprint from the registered `Site_Url` (falling back to `ROOT_URL` before it is registered) instead of hashing an unset value
