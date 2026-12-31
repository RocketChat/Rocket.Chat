---
'@rocket.chat/meteor': patch
---

Prevents ASCII emoticons such as `:-D` and `:-P` from opening the emoji autocomplete popup and matching unrelated hyphenated shortcodes like `:fleur-de-lis:` or `:non-potable_water:`, while keeping `:-1:` available.
