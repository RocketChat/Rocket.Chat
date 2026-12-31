---
'@rocket.chat/ai-search': patch
'@rocket.chat/meteor': patch
---

Fixes AI search changing the search text when a query template is set: `$$` became `$`, and `$&`, `` $` `` and `$'` pasted parts of the template into the query sent to the pipeline
