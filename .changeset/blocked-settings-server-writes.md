---
'@rocket.chat/model-typings': patch
'@rocket.chat/models': patch
'@rocket.chat/meteor': patch
---

Fixes settings listed in `SETTINGS_BLOCKED` silently dropping the values the server writes on its own, such as the Omnichannel guest counter, cloud registration, the license and the setup wizard state. Admins, API clients and apps still cannot change a blocked setting.
