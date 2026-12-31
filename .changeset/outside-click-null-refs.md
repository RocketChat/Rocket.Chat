---
"@rocket.chat/fuselage-hooks": patch
---

Fixes `useOutsideClick` so that unmounted refs do not prevent outside-click detection for mounted elements, while preserving existing behavior for empty and entirely unmounted ref collections.
