---
'@rocket.chat/fuselage': patch
---

Stops `Option` from setting `aria-selected` when it has no `role`, which is invalid on a plain list item. An `Option` rendered by `Options` keeps it, as it gets `role='option'`.
