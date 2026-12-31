---
'@rocket.chat/meteor': patch
'@rocket.chat/model-typings': patch
'@rocket.chat/models': patch
---

Fixes missed mobile notifications when desktop and email notifications are off. Direct mentions still reach eligible users in large rooms, and opting into all messages on one channel no longer enables alerts on other channels.
