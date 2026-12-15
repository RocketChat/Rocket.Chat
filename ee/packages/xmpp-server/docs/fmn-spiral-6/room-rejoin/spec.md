---
status: implemented
standards: [XEP-0045, XEP-0410]
code: [src/muc/MucRoom.ts, src/muc/MucService.ts, src/muc/RemoteMucSession.ts, src/XMPPServer.ts]
tests: [src/muc/MucRoom.spec.ts, src/muc/MucService.spec.ts, src/muc/RemoteMucSession.spec.ts, src/XMPPServer.spec.ts]
---

# Spec: Clients find out they left a room

## Summary

An XMPP client that believes it is in a room hosted here, but is not, is told so and joins again
instead of sending into nothing. Rocket.Chat, as the client of a room hosted on another server,
does the same.

## Motivation

Hosted rooms keep their occupants in memory, so a restart of the XMPP service or a dropped
server-to-server link leaves a remote client showing itself in the room while the room has no such
occupant (native hosted-muc D2). Hand test 2026-12-10 in `fmn-secret`: Gajim kept showing the room,
its messages were dropped without an answer, and its XEP-0410 self-ping got a `result` from the
server's own ping handler, so it never rejoined. The native hosted-muc spec does not cover either
case, and this spec adds to it without changing it.

The same happens the other way. When the server hosting a room restarts, the room forgets the
Rocket.Chat members who were in it, while their sessions here stay joined: the room refuses their
messages, nothing reaches them, and nothing rejoins until this side's service restarts
([remote-muc](../../specs/remote-muc.md) R4). Found 2026-12-14 on the AWS pair, after rc2's XMPP
service restarted. The accepted [connection-recovery](../../intents/connection-recovery.md) intent
sets how a lost session is detected and rejoined; R3 to R6 are the part of it this needs. When
both services restart at once, a workspace's start-up joins can reach the other while it is still
down; remote-muc R5 then keeps no session, and the member stays out of that room until they write
in it (found 2026-12-15 on the AWS pair). R7 covers that case.

## Behaviour

- **R1** A groupchat message with a body or a retraction from a sender who is not an occupant MUST
  be answered with a `not-acceptable` error (XEP-0045 section 7.4) and relayed to nobody.
- **R2** A ping to an occupant JID of a hosted room MUST be answered by the room (XEP-0410): a
  `result` when the sender is that occupant's real JID, `not-acceptable` when it is not, and
  `item-not-found` when the room does not exist. A ping to the room's bare JID or to the server is
  answered by the server as before.

Rocket.Chat as the client of a room hosted on another server:

- **R3** A member's session in a remote room is lost when the room answers a message the session
  sent with `not-acceptable`; when the room sends the session's own presence `unavailable`
  (status 110) with status 332 (service shutdown), or 307 together with 333 (removed for a
  technical error); or when a self-ping (XEP-0410) is answered with an error other than
  `service-unavailable`, `feature-not-implemented`, `remote-server-not-found` or
  `remote-server-timeout`. A self-ping that times out or cannot be sent changes nothing.
- **R4** A joined session self-pings after 15 minutes without a stanza from the room, and at once
  when the room's domain, or a domain it is a subdomain of, opens an inbound connection.
- **R5** A lost session emits `muc.remoteSessionLost` and joins again at once, with the same nick,
  password and history cap. Until the room accepts it, the join is repeated with the route backoff
  ([s2s-connectivity](../../specs/s2s-connectivity.md) R10: up to 1 s, doubling to 5 min) for as
  long as the session exists. A rejoin answered with `forbidden`, `registration-required`,
  `not-authorized`, `item-not-found` or `not-allowed` ends the session as a refused first join does
  (remote-muc R5); any other error is retried.
- **R6** The loss and the rejoin are logged, with the message id the room refused when there is
  one; nothing is posted in the Rocket.Chat room. History the room replays on the rejoin is stored
  once ([message-deduplication](../../specs/message-deduplication.md) R1).
- **R7** The joins the service sends on start for every member of every mirrored remote room
  (remote-muc R4) are retried as R5 retries a rejoin, so a room whose server is down or restarting
  at that moment is joined once it is back. A join a member asks for keeps remote-muc R5: one that
  cannot be sent leaves no session.

## Design

The room answers the self-ping, since only it knows its occupants. Its handler is registered in
the IQ registry before the router's ping handler, and declines anything that is not an occupant
JID, so the router keeps answering every other ping.

The remote-room session decides when it is lost and rejoins itself, since it holds the nick,
password and history cap of its join, and the state that tells a first join (remote-muc R5, never
retried) from a rejoin. The server gives it the IQ requests for the self-ping, routes the room's
error messages to it, and asks every session in a domain to self-ping when that domain connects.
A start-up join is a session that begins in the rejoining state, so it keeps its place while the
room's server is down and is sent at once when that server connects.

## Out of scope

- Keeping occupants across a restart (native hosted-muc D2 is unchanged).
- Telling the sender that the message the room refused was not delivered (connection-recovery's
  ephemeral notice). The refused message is logged, and not sent again.
- A session the room ended on purpose (ban, kick, removal, destroyed room): it is not rejoined,
  and removing the member from the channel, as connection-recovery asks, is left to that intent.

## Known defects

None.

## References

- XEP-0045 section 7.4 and status codes 332, 333; XEP-0410.
- [connection-recovery](../../intents/connection-recovery.md) Constraints.
