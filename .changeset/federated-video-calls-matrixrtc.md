---
'@rocket.chat/meteor': minor
'@rocket.chat/federation-matrix': minor
'@rocket.chat/core-services': minor
'@rocket.chat/core-typings': minor
'@rocket.chat/ddp-client': minor
'@rocket.chat/i18n': minor
'@rocket.chat/model-typings': minor
'@rocket.chat/models': minor
'@rocket.chat/rest-typings': minor
'@rocket.chat/streamer': minor
'@rocket.chat/ui-conference': minor
'@rocket.chat/ui-livekit': minor
---

Adds native video calls in Matrix-federated rooms: with `Federation_Service_MatrixRTC_Enabled` on, members of every homeserver in the room join the same call, each publishing on their own server's LiveKit, and Rocket.Chat and Element Call users see and hear each other, including raised hands and reactions
