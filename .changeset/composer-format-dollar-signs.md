---
'@rocket.chat/meteor': patch
---

Fixes the composer formatting buttons and shortcuts altering selected text that contains `$` sequences such as KaTeX's `$$x^2$$` (which became `$x^2$`) or `$&`
