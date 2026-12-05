---
'@rocket.chat/meteor': minor
'@rocket.chat/core-typings': minor
'@rocket.chat/xmpp-server': minor
'@rocket.chat/core-services': minor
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

Hosted rooms keep history and a message archive (MAM), and show remote users their type, members'
affiliations and roles as Rocket.Chat holds them. A new *FMN Spiral 6 Profile* setting turns on the
TLS profile and lets owners, admins and moderators on other servers manage hosted rooms from their
XMPP clients: kick, voice, bans, member, admin and owner lists, the subject, the configuration form
and destroy. New settings take the peers' certificate authorities and a revocation list, and while
the profile is on the server logs every setting that keeps the workspace from it. Deleting a hosted
room now closes it for its remote occupants.
