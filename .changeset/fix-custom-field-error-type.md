---
'@rocket.chat/meteor': patch
---

Fixed `users.register` to return `errorType: 'error-user-registration-custom-field'` when a required custom field is missing or invalid instead of `error-invalid-body`.
