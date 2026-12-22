# Compliance matrix

Every standard the package implements, implements in part, plans to implement or has decided
against, and the spec that owns it. The rows are derived from the `standards` and `status`
frontmatter of the specs in [specs/](specs/), and from intents that name a standard before
a spec exists; edit the spec or intent, then this table.

Status: `implemented`, `partial` (the spec's Out of scope says what is missing), `planned`
(a spec is agreed, no plan yet), `draft` (a spec exists, not yet agreed), `intent` (wanted,
requirements open), `not-planned` (reason in Notes).

## Core specifications

| Standard | Title | Status | Owner | Notes |
| --- | --- | --- | --- | --- |
| [RFC 6120](https://datatracker.ietf.org/doc/html/rfc6120) | XMPP Core | implemented | [s2s-connectivity](specs/s2s-connectivity.md), [federation-authorization](specs/federation-authorization.md) | S2S only; no C2S; federation-authorization (not implemented) holds refused domains to leaving nothing behind |
| [RFC 6121](https://datatracker.ietf.org/doc/html/rfc6121) | XMPP IM and Presence | partial | [direct-messages](specs/direct-messages.md), [presence](specs/presence.md), [federation-authorization](specs/federation-authorization.md) | chat messages, availability, subscription stanzas; probes answered, `unsubscribed` to anyone but a DM partner; no roster; federation-authorization (not implemented) answers a user without the federation permission as an account that does not exist |
| [RFC 6122](https://datatracker.ietf.org/doc/html/rfc6122) | XMPP Address Format | implemented | [addressing](specs/addressing.md), [display-names](specs/display-names.md) | IDNA domains; no PRECIS; display-names (not implemented) keeps a name that is no valid resourcepart from being a room nick |
| [RFC 2782](https://datatracker.ietf.org/doc/html/rfc2782) | DNS SRV | implemented | [s2s-connectivity](specs/s2s-connectivity.md) | |
| [RFC 7622](https://datatracker.ietf.org/doc/html/rfc7622) | XMPP Address Format | intent | [accreditation-readiness](intents/accreditation-readiness.md) | structural JID validation with `jid-malformed`; obsoletes RFC 6122 |
| [RFC 8265](https://datatracker.ietf.org/doc/html/rfc8265) | PRECIS Usernames and Passwords | intent | [accreditation-readiness](intents/accreditation-readiness.md) | localparts compared under UsernameCaseMapped |
| [RFC 9525](https://datatracker.ietf.org/doc/html/rfc9525) | Service Identity in TLS | intent | [accreditation-readiness](intents/accreditation-readiness.md) | peer certificates never matched on the subject CN |

## XEPs

| Standard | Title | Status | Owner | Notes |
| --- | --- | --- | --- | --- |
| [XEP-0030](https://xmpp.org/extensions/xep-0030.html) | Service Discovery | implemented | [service-discovery](specs/service-discovery.md), [chat-states](specs/chat-states.md) | chat-states answers disco#info on a user's bare JID for their DM partner |
| [XEP-0045](https://xmpp.org/extensions/xep-0045.html) | Multi-User Chat | partial | [hosted-muc](specs/hosted-muc.md), [remote-muc](specs/remote-muc.md), [chat-states](specs/chat-states.md), [federation-authorization](specs/federation-authorization.md), [display-names](specs/display-names.md) | no configuration, admin IQ, history on join, passwords, nick changes; chat-states relays chat states in rooms; federation-authorization (not implemented) keeps users without the federation permission out of rooms' occupants; display-names (not implemented) makes a local member's name their room nick and changes it with the name |
| [XEP-0106](https://xmpp.org/extensions/xep-0106.html) | JID Escaping | implemented | [addressing](specs/addressing.md) | |
| [XEP-0185](https://xmpp.org/extensions/xep-0185.html) | Dialback Key Generation and Validation | implemented | [s2s-connectivity](specs/s2s-connectivity.md) | |
| [XEP-0199](https://xmpp.org/extensions/xep-0199.html) | XMPP Ping | implemented | [ping](specs/ping.md) | answers only; never sends |
| [XEP-0220](https://xmpp.org/extensions/xep-0220.html) | Server Dialback | implemented | [s2s-connectivity](specs/s2s-connectivity.md) | all three roles |
| [XEP-0249](https://xmpp.org/extensions/xep-0249.html) | Direct MUC Invitations | partial | [remote-muc](specs/remote-muc.md) | inbound only; hosted rooms send mediated invites |
| [XEP-0308](https://xmpp.org/extensions/xep-0308.html) | Last Message Correction | partial | [message-corrections](specs/message-corrections.md) | both ways, and between the XMPP occupants of a hosted room |
| [XEP-0421](https://xmpp.org/extensions/xep-0421.html) | Occupant identifiers for semi-anonymous MUCs | partial | [message-corrections](specs/message-corrections.md) | read in remote rooms to tell apart occupants who held the same nick; hosted rooms do not stamp it |
| [XEP-0359](https://xmpp.org/extensions/xep-0359.html) | Unique and Stable Stanza IDs | partial | [message-deduplication](specs/message-deduplication.md) | inbound only; nothing stamped outbound; a room's ids are trusted without a disco check (message-deduplication D4) |
| [XEP-0085](https://xmpp.org/extensions/xep-0085.html) | Chat State Notifications | implemented | [chat-states](specs/chat-states.md) | typing indicators in DMs and rooms; no `inactive` or `gone` sent; no threads; no per-user control |
| [XEP-0115](https://xmpp.org/extensions/xep-0115.html) | Entity Capabilities | implemented | [chat-states](specs/chat-states.md) | published for local users so clients send them chat states; peers' caps are not read |
| [XEP-0184](https://xmpp.org/extensions/xep-0184.html) | Message Delivery Receipts | draft | [delivery-receipts](specs/delivery-receipts.md) | required for the end product |
| [XEP-0066](https://xmpp.org/extensions/xep-0066.html) | Out of Band Data | draft | [file-transfer](specs/file-transfer.md) | file URLs both ways; the only file path |
| [XEP-0363](https://xmpp.org/extensions/xep-0363.html) | HTTP File Upload | draft | [file-transfer](specs/file-transfer.md) | the URLs its clients produce are accepted; the upload slot service itself is C2S and is not implemented |
| [XEP-0424](https://xmpp.org/extensions/xep-0424.html) | Message Retraction | draft | [message-retraction](specs/message-retraction.md) | required for the end product; needs outbound XEP-0359 ids |
| [XEP-0172](https://xmpp.org/extensions/xep-0172.html) | User Nickname | draft | [display-names](specs/display-names.md) | a local user's name on every DM message and subscription request sent for them, a remote user's name read from theirs; not in rooms; no nickname management over PEP |
| [XEP-0203](https://xmpp.org/extensions/xep-0203.html) | Delayed Delivery | intent | [message-ordering](intents/message-ordering.md) | history a remote room replays is ordered by the room's stamp, clamped to arrival |
| [XEP-0410](https://xmpp.org/extensions/xep-0410.html) | MUC Self-Ping | intent | [connection-recovery](intents/connection-recovery.md) | detects remote-room sessions a room dropped silently |
| [XEP-0313](https://xmpp.org/extensions/xep-0313.html) | Message Archive Management | intent | [room-history](intents/room-history.md) | hosted rooms serve no history over XMPP; the intent ships XEP-0045 history on join first, MAM later |

## Not planned

Decided against, with the reason. A row moves out of here by an intent or a spec that says
why the reason no longer holds.

| Standard | Title | Status | Owner | Notes |
| --- | --- | --- | --- | --- |
| [XEP-0368](https://xmpp.org/extensions/xep-0368.html) | SRV records for XMPP over TLS | not-planned | | STARTTLS on 5269 is enough for the end product; direct TLS would add a second listener and SRV name for a transport peers treat as optional ([ADR 0004](adr/0004-starttls-required-sasl-external-preferred-dialback-fallback.md)) |
| [XEP-0198](https://xmpp.org/extensions/xep-0198.html) | Stream Management | not-planned | | optional on S2S and peers interoperate without it; only guards stanzas lost on a socket that dies mid-write, documented in [s2s-connectivity](specs/s2s-connectivity.md) R10. Revisit if operations show losses |
| [XEP-0258](https://xmpp.org/extensions/xep-0258.html) | Security Labels in XMPP | not-planned | | out of scope for now, together with its STANAG 4774/4778 mapping; a future release starts with an intent |
| [XEP-0167](https://xmpp.org/extensions/xep-0167.html) | Jingle RTP Sessions | not-planned | | voice and video over XMPP are outside the end product |
| [XEP-0234](https://xmpp.org/extensions/xep-0234.html) | Jingle File Transfer | not-planned | [file-transfer](specs/file-transfer.md) | federated servers reach each other over HTTPS, so file URLs (XEP-0066) carry files both ways |
| [XEP-0114](https://xmpp.org/extensions/xep-0114.html) | Jabber Component Protocol | not-planned | | the native server is a server, not a component attached to another one; administrators who want a component have the Matrix-bridge XMPP integration ([ADR 0002](adr/0002-integration-service-runs-only-as-a-microservice.md)) |
