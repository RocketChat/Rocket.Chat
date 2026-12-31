---
'@rocket.chat/meteor': patch
---

Fixes user data downloads getting stuck, and blocking every download requested after them, when the server restarts while a download is being prepared. A download whose zip file is gone now rebuilds it, and one whose exported data is gone is skipped so the next download can run.
