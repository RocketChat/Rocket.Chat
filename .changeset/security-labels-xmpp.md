---
'@rocket.chat/meteor': minor
'@rocket.chat/core-typings': minor
'@rocket.chat/rest-typings': minor
'@rocket.chat/abac': minor
'@rocket.chat/xmpp-server': minor
'@rocket.chat/security-labels': minor
'@rocket.chat/models': minor
'@rocket.chat/model-typings': minor
'@rocket.chat/core-services': minor
'@rocket.chat/i18n': minor
---

Adds security labels to ABAC. An administrator loads a security policy (SPIF). Members then label
messages with a classification and categories. Each reader sees a labelled message only when their
attributes clear it. Over XMPP federation, labels travel as XEP-0258 security labels, and each
remote server receives only what its recorded clearance covers.
