---
'@rocket.chat/fuselage-hooks': patch
---

Fixes `useMergedRefs` so it rebinds when the passed refs change between renders and preserves React 19 cleanup functions returned by callback refs
