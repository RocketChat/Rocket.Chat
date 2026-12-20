---
'@rocket.chat/meteor': patch
---

Fixes message search `on:`, `before:` and `after:` filters using the wrong day for users outside UTC: the day now starts at midnight in the user's own time zone, including offsets with half hours such as UTC+5:30.
