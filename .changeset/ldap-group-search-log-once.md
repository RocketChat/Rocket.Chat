---
'@rocket.chat/meteor': patch
---

Fixes LDAP sync filling the log with "Please setup LDAP Group Filter and LDAP Group BaseDN" for every group of every user when roles or channels are synced by checking each group without a group filter or base DN. The message is now logged once for each incomplete setup.
