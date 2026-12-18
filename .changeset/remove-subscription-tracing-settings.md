---
'@rocket.chat/meteor': patch
'@rocket.chat/i18n': patch
---

Removes the "Trace subscription calls" and "Trace subscription filter" log settings and the `rocketchat_meteor_subscriptions` and `rocketchat_meteor_subscriptions_seconds` metrics, which no longer had any effect
