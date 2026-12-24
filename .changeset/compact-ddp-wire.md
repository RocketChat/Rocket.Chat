---
'@rocket.chat/meteor': minor
'@rocket.chat/ddp-client': minor
'@rocket.chat/ddp-server': minor
'@rocket.chat/ddp-streamer': minor
---

Adds `rc-ddp.2`, an opt-in realtime wire that clients choose in the WebSocket handshake: the stored login token travels in the handshake, so the session is logged in before its first frame, and frames are compact arrays instead of DDP objects. The web client uses it; clients that don't offer it keep DDP unchanged. `DDPSDK.create` accepts `compactWire` and `getHandshakeToken` to opt in.
