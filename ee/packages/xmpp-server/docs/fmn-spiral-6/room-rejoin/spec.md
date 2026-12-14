---
status: implemented
standards: [XEP-0045, XEP-0410]
code: [src/muc/MucRoom.ts, src/muc/MucService.ts, src/XMPPServer.ts]
tests: [src/muc/MucRoom.spec.ts, src/muc/MucService.spec.ts]
---

# Spec: Clients find out they left a hosted room

## Summary

An XMPP client that believes it is in a room hosted here, but is not, is told so and joins again
instead of sending into nothing.

## Motivation

Hosted rooms keep their occupants in memory, so a restart of the XMPP service or a dropped
server-to-server link leaves a remote client showing itself in the room while the room has no such
occupant (native hosted-muc D2). Hand test 2026-12-10 in `fmn-secret`: Gajim kept showing the room,
its messages were dropped without an answer, and its XEP-0410 self-ping got a `result` from the
server's own ping handler, so it never rejoined. The native hosted-muc spec does not cover either
case, and this spec adds to it without changing it.

## Behaviour

- **R1** A groupchat message with a body or a retraction from a sender who is not an occupant MUST
  be answered with a `not-acceptable` error (XEP-0045 section 7.4) and relayed to nobody.
- **R2** A ping to an occupant JID of a hosted room MUST be answered by the room (XEP-0410): a
  `result` when the sender is that occupant's real JID, `not-acceptable` when it is not, and
  `item-not-found` when the room does not exist. A ping to the room's bare JID or to the server is
  answered by the server as before.

## Design

The room answers the self-ping, since only it knows its occupants. Its handler is registered in
the IQ registry before the router's ping handler, and declines anything that is not an occupant
JID, so the router keeps answering every other ping.

## Out of scope

- Keeping occupants across a restart (native hosted-muc D2 is unchanged).

## Known defects

### D1 Rocket.Chat does not notice it left a room hosted on another server

The other half of this spec's motivation, with Rocket.Chat as the client: when the server hosting a
room restarts, the room forgets the Rocket.Chat members who were in it, while their sessions here stay
`joined`. The room answers their messages with `not-acceptable` (R1 on a Rocket.Chat host), which the
session drops, and the session never self-pings, so nothing rejoins until this side's service restarts
([remote-muc](../../specs/remote-muc.md) R4). Found 2026-12-14 on the AWS pair: after rc2's XMPP
service restarted, alice@rc1 stayed in rc2's room on rc1, and messages stopped in both directions; a
room created after the restart worked. Expected: a `not-acceptable` answer to a message this session
sent, or a failed self-ping, rejoins the room. Test: `RemoteMucSession.spec.ts`, skipped.

## References

- XEP-0045 section 7.4; XEP-0410.
