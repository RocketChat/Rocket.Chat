---
'@rocket.chat/meteor': patch
---

Fixes LDAP team sync not removing users from teams they left in LDAP when ABAC is enabled and there was no team to add. The first sync after upgrading removes users from teams they should already have left.
