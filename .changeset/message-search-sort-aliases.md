---
'@rocket.chat/meteor': patch
---

Fixes message search treating part of a long sorting filter such as `order:ascending` or `sort:descending` as a search term.

Recognizes complete sorting filters regardless of case while preserving sorting keywords in quoted phrases and regex literals. Uses the same sorting filter rules for encrypted-room search, which continues to list results newest first.
