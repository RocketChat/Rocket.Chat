---
'@rocket.chat/meteor': minor
'@rocket.chat/core-typings': minor
'@rocket.chat/i18n': minor
'@rocket.chat/xmpp-server': minor
'@rocket.chat/xmpp-server-service': minor
---

Moves the native XMPP server from the `federation` license module to its own module, `xmpp-federation`. Without it, the settings under **Administration → Settings → Federation → XMPP Server (Native)** are locked, the server does not listen for other XMPP servers, XMPP federated rooms cannot be created, and existing ones are read-only, with a notice in place of the message box. Turning the native XMPP server off makes them read-only too. A workspace that uses the native XMPP server needs a license with `xmpp-federation` before it upgrades. Matrix federation, including its XMPP bridge, still depends on `federation` only.
