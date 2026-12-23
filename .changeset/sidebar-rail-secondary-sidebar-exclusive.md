---
'@rocket.chat/meteor': patch
'@rocket.chat/i18n': patch
'@rocket.chat/ui-client': patch
'@rocket.chat/ui-account': patch
---

Stops the Filters and secondary sidebar feature preview from working together with Sidebar rail: the Filters and secondary sidebar toggle is turned off and locked while Sidebar rail is on, and a user who already had both on gets only Sidebar rail
