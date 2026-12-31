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

Device logout and E2E key reset now revoke the login tokens before disconnecting the live sessions, so a failed disconnect no longer leaves the session valid.
