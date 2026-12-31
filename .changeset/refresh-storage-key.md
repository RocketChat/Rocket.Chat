---
'@rocket.chat/fuselage-hooks': patch
---

Fixes an issue where switching storage keys in `useLocalStorage` or `useSessionStorage` could cause updates to use the previous key's value.
