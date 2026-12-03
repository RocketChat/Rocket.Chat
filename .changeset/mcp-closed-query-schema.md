---
'@rocket.chat/meteor': patch
---

Fixes the MCP read tools of endpoints that refuse unknown query parameters: their input schema now says `additionalProperties: false`, so a client does not send a parameter that the endpoint refuses.
