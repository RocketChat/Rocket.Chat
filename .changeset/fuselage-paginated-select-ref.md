---
'@rocket.chat/fuselage': patch
---

Fixes `PaginatedSelect` and `PaginatedSelectFiltered` dropping their internal `containerRef` when a caller passes a `ref`, and forwards the caller `ref` to the focusable control instead of the outer wrapper
