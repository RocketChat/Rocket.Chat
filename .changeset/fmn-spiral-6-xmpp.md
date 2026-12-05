---
'@rocket.chat/meteor': minor
'@rocket.chat/core-typings': minor
'@rocket.chat/xmpp-server': minor
'@rocket.chat/i18n': minor
---

Brings the native XMPP server closer to the NATO FMN Spiral 6 profile for text-based collaboration.
The server answers entity time, last activity and vCard requests, and tells remote users that a
hosted room is logged. Local users send from a full JID. An `fmn-spiral-6` TLS profile accepts
only strong TLS 1.2 suites and peers whose certificate proves their domain, checks a revocation list
and caps sessions at 48 hours. Federation security events go to the audit log, administrators see
a banner when a peer is refused for its certificate, and room exports show each message's
classification. Inbound peer certificates are now verified, so peers can authenticate with SASL
EXTERNAL.
