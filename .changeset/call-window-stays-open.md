---
'@rocket.chat/meteor': patch
'@rocket.chat/i18n': patch
'@rocket.chat/ui-conference': patch
'@rocket.chat/ui-livekit': patch
---

Fixes the video conference window closing by itself when a call that runs in the window (LiveKit) cannot be reached, loses its connection, is joined from another device, or ends. The window now stays open, says what happened and, where the call is still there, offers to join again.
