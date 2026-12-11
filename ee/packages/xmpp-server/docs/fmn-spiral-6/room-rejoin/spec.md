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

None.

## References

- XEP-0045 section 7.4; XEP-0410.
