---
'@rocket.chat/meteor': patch
'@rocket.chat/xmpp-server': patch
---

Fixes how XMPP federation addresses local users. A user whose username holds a character an XMPP address cannot carry, such as `'`, `@` or a space, now sends from and is reached at their escaped address, as XEP-0106 defines. A user whose username looks like an XMPP address, as when a SAML or LDAP sync copies an email address into it, is no longer taken for an XMPP account. They can be added to any room, even with the XMPP server disabled, and can open DMs with XMPP users and join the rooms the workspace hosts. An XMPP account named like such a user is refused from the rooms the workspace hosts, so it can no longer join a private room through their membership, or remove them from a room by leaving it. A remote server can no longer address a remote user as if they were a local user, which let it store a DM between two remote users. A local user whose username has upper case is now reached when a remote server lowercases their address, as Openfire does. An XMPP address typed or received with upper case now names the same remote user, instead of creating a second one with its own DM.
