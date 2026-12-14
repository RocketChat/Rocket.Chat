---
'@rocket.chat/ui-kit': minor
'@rocket.chat/fuselage-ui-kit': minor
'@rocket.chat/meteor': minor
---

Adds the UiKit `iframe` block for modals and contextual bars. The app pushes `data` to the page, and the page sends block actions, view state and resize requests back over a `MessagePort` that the host hands only to the document it loaded. App endpoints are now served with `Vary: Sec-Fetch-Dest`. In browsers that send that header, app endpoints loaded as anything but a top-level document also get a `Content-Security-Policy: sandbox` header without `allow-same-origin`, so framed app pages lose same-origin access to the workspace.
