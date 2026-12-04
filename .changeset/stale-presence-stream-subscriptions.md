---
'@rocket.chat/ddp-server': patch
'@rocket.chat/streamer': patch
'@rocket.chat/presence': patch
---

Fixes stream subscriptions staying registered after an unsubscribe or disconnect during subscribe, a re-login on an open socket keeping the first user's connection, an overlapping reconnect showing an online user as offline, the rooms-changed stream missing or duplicating room listeners, and an ended call leaving "On a call" behind as the status text
