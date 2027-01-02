---
'@rocket.chat/meteor': patch
---

Fixes FCM push notification retries firing almost immediately when the `Retry-After` header on a 429 response is an HTTP date, negative, or otherwise invalid, instead of waiting before retrying
