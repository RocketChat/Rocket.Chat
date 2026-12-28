---
'@rocket.chat/meteor': patch
---

Fixes recurring jobs being registered more than once when two or more instances register them at the same time, which made each copy run on its own
