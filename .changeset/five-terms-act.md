---
'@rocket.chat/meteor': patch
---

Fixes high CPU and memory usage in rooms with many link previews that embed a player (Loom, YouTube). Only the 5 most recent stay loaded when they are off screen.
