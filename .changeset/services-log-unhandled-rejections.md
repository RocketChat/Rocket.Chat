---
'@rocket.chat/presence-service': patch
'@rocket.chat/account-service': patch
'@rocket.chat/authorization-service': patch
'@rocket.chat/queue-worker': patch
'@rocket.chat/omnichannel-transcript': patch
'@rocket.chat/xmpp-server-service': patch
---

Keeps the presence, account, authorization, queue worker, omnichannel transcript and XMPP services running when a promise rejection goes unhandled, logging the error instead of crashing the service
