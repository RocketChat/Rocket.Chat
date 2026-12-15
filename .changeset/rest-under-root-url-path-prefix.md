---
'@rocket.chat/meteor': patch
---

Fixes the web client failing to load data when `ROOT_URL` has a path, such as `https://example.com/chat`: the REST API, webhooks, app endpoints, app interactions and OAuth sign-in now answer under that path
