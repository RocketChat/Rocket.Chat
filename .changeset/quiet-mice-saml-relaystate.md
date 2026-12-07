---
'@rocket.chat/meteor': patch
---

Preserve the SAML login client context when IdPs reorder or URL-encode RelayState parameters, allowing mobile system-browser sign-ins to complete their deep-link callback after MFA.
