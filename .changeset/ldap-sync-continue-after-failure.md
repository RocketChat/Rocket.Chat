---
'@rocket.chat/meteor': patch
---

Fixes LDAP sync stopping at the first failure for a user, so a role, channel or team that cannot be applied no longer prevents the remaining channels and teams from being synced.
