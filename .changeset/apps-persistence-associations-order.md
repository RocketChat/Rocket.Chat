---
'@rocket.chat/meteor': patch
'@rocket.chat/model-typings': patch
'@rocket.chat/models': patch
---

Fixes apps not updating a persistence record, or creating a duplicate of it, when its associations are given in a different order from the one they were saved in
