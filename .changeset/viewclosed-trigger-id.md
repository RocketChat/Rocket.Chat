---
'@rocket.chat/meteor': patch
---

fix: Pass the `triggerId` to apps on `viewClosed` interactions so an app can open a modal in response to a view being closed
