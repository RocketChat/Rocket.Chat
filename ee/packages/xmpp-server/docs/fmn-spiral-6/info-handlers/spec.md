---
status: partial
standards: [XEP-0202, XEP-0012, XEP-0054, XEP-0160, XEP-0199, XEP-0115]
code: [src/iq/info.ts, src/iq/disco.ts, src/XMPPServer.ts, src/service/XMPPServerService.ts]
tests: [src/iq/info.spec.ts, src/service/userCard.spec.ts]
---

# Spec: Information handlers

## Summary

The server answers the small information requests of the FMN core profile: its time, how long it
has been running, and a user's vCard for the people that user already talks to. It discloses no
user to anyone else.

## Motivation

FMN Spiral 6 PRF-3 (Core) lists XEP-0012, 0054, 0115, 0160, 0199 and 0202 among the protocols a chat
service supports. Ping (XEP-0199) was already answered. The native project's rules limit what these
handlers may say. A disco query on a user address gets no disco answer
([service-discovery R8](../../specs/service-discovery.md)), and presence goes only to existing DM
partners ([ADR 0010](../../adr/0010-presence-subscriptions-auto-accepted-only-from-dm-partners.md)).
So nothing here may confirm that a user exists to a server they have not talked to. This is WI-6.6
in the plan; it has no intent document of its own.

## Behaviour

- **R1** An entity time request (XEP-0202) to the server domain MUST be answered with the current
  time in UTC (`tzo` `+00:00`). The same request to anything else MUST be answered with
  `service-unavailable`.
- **R2** A last activity request (XEP-0012) to the server domain MUST be answered with the number
  of whole seconds the server has been running (XEP-0012 section 5). The same request to a user, the
  MUC service or a room MUST be answered with `service-unavailable`.
- **R3** A vCard request (XEP-0054) to a local user MUST be answered with the user's name (`FN`) and
  username (`NICKNAME`), and nothing else, only when the asking user already shares an XMPP direct
  message with that user. Every other vCard request, including one for a user who does not exist,
  MUST be answered with `service-unavailable`, so the two cannot be told apart.
- **R4** Disco#info on the server domain MUST advertise `urn:xmpp:time`, `jabber:iq:last` and
  `vcard-temp`.
- **R5** A message to a local user who is offline MUST be kept and shown when they next sign in
  (XEP-0160). Rocket.Chat already stores every message, so nothing is built for this.

## Design

`registerInfoHandlers` (`src/iq/info.ts`) adds the three handlers to the IQ registry (WI-6.1).
`XMPPServer` notes when it starts so the last activity handler can report its uptime. The vCard
handler asks a new delegate, `describeUser`. The service answers through `sharesDirectMessage`,
the same rule ADR 0010 uses for presence, so whoever can see a user's presence can read their
vCard and no one else can.

## Out of scope

- Entity capabilities (XEP-0115). The server sends presence only on behalf of users, and a `<c/>`
  element would invite a disco#info query on the user's address, which service-discovery R8 does
  not answer. Left as an open question for the FMN profile.
- Photos and any vCard field other than `FN` and `NICKNAME`; vCard updates (`set`).
- Last activity of a user, which would disclose when they were last online.
- Software version (XEP-0092): a Spiral 4 requirement only.

## Known defects

None.

## Open questions

- **Q1** Does an FMN interop check expect XEP-0115 caps in presence from a server that answers no
  disco on user addresses? If it does, the caps node has to be answered by the server domain.

## References

- XEP-0012 Last Activity; XEP-0054 vcard-temp; XEP-0115 Entity Capabilities; XEP-0160 Best
  Practices for Handling Offline Messages; XEP-0199 XMPP Ping; XEP-0202 Entity Time.
- FMN Spiral 6 Service Instructions for Text-based Collaboration v6.0.0, PRF-3.
