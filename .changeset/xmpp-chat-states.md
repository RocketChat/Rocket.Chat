---
'@rocket.chat/meteor': minor
'@rocket.chat/i18n': minor
'@rocket.chat/xmpp-server': minor
---

Adds typing indicators to native XMPP federation, as XEP-0085 chat states. Rocket.Chat users and XMPP users now see each other typing in DMs, in the XMPP rooms the workspace hosts, and in rooms on remote XMPP servers. An indicator clears when the message arrives, when the user stops typing, or after 30 seconds without a new chat state. A contact who replies without chat states stops receiving them until their client sends one. Rocket.Chat users advertise chat states through service discovery and the entity capabilities on their presence, so that XMPP clients which check, such as Gajim, send theirs. The new **Exchange Typing Indicators** setting under **Administration → Settings → Federation → XMPP Server (Native)**, on by default, turns them off for the whole workspace in both directions; users cannot turn them off one by one.
