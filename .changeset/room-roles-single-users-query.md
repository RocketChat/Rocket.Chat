---
'@rocket.chat/meteor': patch
---

Improves the performance of loading a room's owners, moderators and leaders when real names are shown, by fetching all of their names in a single database query instead of one full user lookup per role holder
