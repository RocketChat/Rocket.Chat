# Remote occupants are authorized by their server's clearance, not their own

- **Status:** accepted
- **Date:** 2026-12
- **Scope:** XMPP rooms with ABAC attributes; [spec R14](../spec.md). Departs from
  [hosted-muc R18](../../specs/hosted-muc.md) and [remote-muc R13](../../specs/remote-muc.md),
  which stay as written for the native project.

## Decision

With a security policy active, an XMPP room may carry ABAC attributes. Local members are
evaluated by their own attributes, as in any room. A remote occupant is evaluated by the
clearance recorded for their domain: they may join, and receive labelled messages, only as far as
their server is cleared. Each remote server checks its own users against their own clearances.
Matrix-federated rooms stay excluded from ABAC.

## Why

Rocket.Chat cannot see a remote user's attributes, which is why hosted-muc R18 keeps XMPP rooms
out of ABAC. FMN enforcement (as Isode implements it) instead trusts the peer server to enforce
its users' clearances and checks the peer as a whole. That makes labelled federated rooms
possible without evaluating remote users.

### Alternatives rejected

- **Keep XMPP rooms out of ABAC.** Labelled rooms could then never be federated, which is the
  point of Spiral 6.
- **Ask the remote server for each user's attributes.** No standard carries them, and the peer
  would have to trust us with them.

## Consequences

`assertRoomAcceptsAttributes` and room creation accept attributes on `xmppFederation` rooms while
a policy is active. A peer's clearance bounds everything its users can see in our rooms; a
mis-set clearance exposes the room to that whole server.
