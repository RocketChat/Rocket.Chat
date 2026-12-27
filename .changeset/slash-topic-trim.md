---
'@rocket.chat/meteor': patch
---

Fixes `/topic` saving the topic with a leading space, and `/topic` with nothing after it setting a blank topic instead of clearing it
