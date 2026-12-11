---
'@rocket.chat/meteor': patch
'@rocket.chat/presence-service': patch
'@rocket.chat/account-service': patch
'@rocket.chat/authorization-service': patch
'@rocket.chat/ddp-streamer': patch
'@rocket.chat/queue-worker': patch
'@rocket.chat/omnichannel-transcript': patch
'@rocket.chat/xmpp-server-service': patch
---

Fixes microservices crashing when an event fails to be delivered to the other services, for example when it is larger than the NATS maximum payload size. The failure is now logged and the service keeps running
