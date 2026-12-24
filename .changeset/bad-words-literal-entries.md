---
'@rocket.chat/meteor': patch
---

Fixes the bad words filter turning off its non-Latin word matching when a listed word contains characters such as `+` or `(`, matches listed words as literal text, and stops masking non-Latin words that are also listed as allowed words
