---
'@rocket.chat/meteor': patch
---

Fixes the LDAP background sync running nonstop, and filling the log, when its interval setting is empty or invalid. The sync now falls back to the default interval's schedule, every 24 hours.
