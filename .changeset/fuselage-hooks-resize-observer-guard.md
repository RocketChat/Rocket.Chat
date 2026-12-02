---
'@rocket.chat/fuselage-hooks': patch
---

Fixes `useResizeObserver`, `useContentBoxSize`, `useBorderBoxSize` and `usePosition` throwing in runtimes without `ResizeObserver`, such as React Native. Where it does not exist, the size hooks skip observing and return their initial sizes, and `usePosition` no longer repositions when the anchor or target resizes.
