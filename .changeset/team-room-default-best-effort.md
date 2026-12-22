---
'@rocket.chat/meteor': patch
---

Fixes marking a team room as auto-join stopping at the first team member who cannot join it: the remaining members are still added, and the failure is logged on the server.
