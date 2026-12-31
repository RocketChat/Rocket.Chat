---
'@rocket.chat/ai-search': patch
---

Fixes AI search date filter normalization to reject overflow calendar dates such as `2026-02-31`
