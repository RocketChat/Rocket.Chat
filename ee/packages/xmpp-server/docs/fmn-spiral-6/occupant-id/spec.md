---
status: implemented
standards: [XEP-0421, XEP-0359]
code: [src/muc/occupantId.ts, src/muc/stanzas.ts, src/muc/archive.ts, src/muc/MucRoom.ts, src/muc/MucService.ts, src/iq/disco.ts, src/config.ts, src/service/XMPPServerService.ts]
tests: [src/muc/MucRoom.spec.ts, src/muc/archive.spec.ts, src/iq/disco.spec.ts, src/service/roomHistory.spec.ts]
---

# Spec: Occupant ids in hosted rooms

## Summary

Rooms hosted here give each account a stable, opaque occupant id (XEP-0421) and say they stamp stanza
ids, so XMPP clients can retract messages in them and apply retractions from Rocket.Chat.

## Motivation

Hand test 2026-12-10 (H14, H15 in fmn-lobby): Gajim greyed out *Retract* for ana's and ben's
messages. Gajim offers it in a room only when the room advertises `urn:xmpp:occupant-id:0`, and it
keeps a live message's stanza id only when the room advertises `urn:xmpp:sid:0`; it also ignores a
retraction in a room without occupant ids. Hosted rooms stamped stanza ids without advertising
them, and stamped no occupant ids (native compliance: XEP-0421 is read in remote rooms only). So
[message retraction](../message-retraction/spec.md) R2 and R3 could not work in hosted rooms with
Gajim. This spec adds the stamping without changing the native specs.

## Behaviour

- **R1** A hosted room's `disco#info` MUST advertise `urn:xmpp:sid:0` and `urn:xmpp:occupant-id:0`.
- **R2** Every presence of an occupant and every message the room sends from one (live, replayed on
  join, or returned by an archive query) MUST carry `<occupant-id xmlns='urn:xmpp:occupant-id:0'/>`
  with that account's id in the room. The id is the same for every resource and nick of one account
  in one room and across restarts, differs from room to room, and tells nothing of the account.
  Rocket.Chat members of the room get theirs too.
- **R3** An occupant id a client puts in its own stanza MUST never be passed on.

## Design

The id is an HMAC-SHA256 of the room JID and the account's bare JID, cut to 22 base64url
characters. Its key comes from the workspace's lasting message-id secret (ADR 0014) with its own
prefix, so ids survive restarts; without that secret, the core makes up a key for the run. R3 holds
because the room builds every stanza it sends from parsed fields and never copies a client's
elements.

Agent choice, a gap until the PM confirms it: ids are kept stable across restarts by reusing the
message-id secret rather than a setting of their own.

## Out of scope

- Rooms hosted elsewhere: the remote room stamps its own ids (native message-corrections).

## Known defects

None.

## References

- XEP-0421 sections 4 and 5; XEP-0359.
- [Message retraction](../message-retraction/spec.md) R2, R3, R6.
