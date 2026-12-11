---
'@rocket.chat/meteor': patch
---

Fixes webhook integration scripts failing on every request after one request exceeds the script memory limit, until the integration was edited or the server restarted
