---
'@rocket.chat/meteor': patch
'@rocket.chat/ui-conference': patch
---

Fixes the video conference window opening the workspace's home when it was asked to close and the browser refused, as it does for a window opened by its address. The window now leaves the call and says it can be closed.
