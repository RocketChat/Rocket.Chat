---
'@rocket.chat/ui-kit': minor
'@rocket.chat/fuselage-ui-kit': minor
'@rocket.chat/meteor': minor
---

Adds the UiKit `iframe` block for modals and contextual bars, with a `postMessage` bridge: the app pushes `data` to the page, and the page sends block actions, view state and resize requests back. App endpoints loaded in a frame are now served with a `Content-Security-Policy: sandbox` header, so they never run with the workspace origin.
