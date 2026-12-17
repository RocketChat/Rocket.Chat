---
'@rocket.chat/meteor': patch
---

Fixes auto-translate mention and channel tokenization treating dots as regex wildcards and crashing on usernames or channel names containing regular expression metacharacters