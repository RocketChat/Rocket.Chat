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

Fixes microservices crashing when an event cannot be sent, for example when it exceeds the NATS payload limit. The service logs the failure and keeps running.

Device logout now revokes the login token and records the logout even if the request to disconnect the live session fails. In that case, the logout endpoint returns HTTP 500. E2E key reset revokes login tokens before requesting disconnection and no longer waits for the broadcast.
