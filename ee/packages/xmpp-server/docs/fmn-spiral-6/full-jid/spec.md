---
status: implemented
standards: [RFC 6120, RFC 6121]
code: [src/jid/resource.ts, src/XMPPServer.ts, src/muc/RemoteMucSession.ts]
tests: [src/jid/resource.spec.ts, tests/integration/routing.spec.ts]
---

# Spec: Local users as full JIDs

## Summary

What a local user sends over federation comes from a full JID, `user@domain/rocketchat`, so every
user can be identified as FMN asks.

## Motivation

FMN Spiral 6 SREQ-604 asks that each user be identifiable by a full JID, `user@domain/resource`.
Local users went out with a resource only inside remote rooms
([addressing R7](../../specs/addressing.md)); direct messages and presence left from the bare JID.
The native project lists resource handling for local users as out of scope, so this spec adds it
without changing that spec. It is WI-6.9 in the plan, with no intent document of its own.

## Behaviour

- **R1** A direct message, an availability presence, the real JID of a local occupant of a hosted
  room and the inviter of a room invitation MUST carry a local user's full JID with the resource
  `rocketchat`, the same resource remote rooms already see (addressing R7).
- **R2** Presence subscription requests and answers, and presence probes, MUST keep the bare JID,
  as RFC 6121 section 3 asks.
- **R3** A stanza addressed to a local user's full JID, with any resource, MUST reach that user as
  one to the bare JID does.

## Design

The protocol core adds the resource where a local user's stanza is built (`asLocalFullJid`), so the
service keeps passing bare addresses and no caller can forget it. A full address, or an address at
another domain, is left as given. R3 holds already: every inbound handler reduces the addressee to
its bare JID before looking up the user.

## Out of scope

- One resource per Rocket.Chat session or device. Rocket.Chat users have no XMPP sessions of their
  own, so one fixed resource names them all.
- Resource binding for clients: this package serves server-to-server links only.

## Known defects

None.

## References

- RFC 6120 section 1.4 and RFC 6121 section 3 (subscriptions use bare JIDs).
- FMN Spiral 6 Service Instructions for Text-based Collaboration v6.0.0, SREQ-604.
