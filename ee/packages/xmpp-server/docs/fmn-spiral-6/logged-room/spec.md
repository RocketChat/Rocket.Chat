---
status: implemented
standards: [XEP-0045]
code: [src/muc/MucRoom.ts, src/muc/stanzas.ts]
tests: [src/muc/MucRoom.spec.ts]
---

# Spec: Logged-room warning

## Summary

A remote user who joins a room hosted here is told that the room is logged.

## Motivation

FMN Spiral 6 SREQ-150 asks that users be warned when a chat room is logged. XEP-0045 section
7.2.12 does this with status code 170 in the self-presence the joining user receives. Rocket.Chat
keeps every message of every room, so every hosted room is logged. The item is small and comes
straight from one SREQ, so it has no intent document of its own; it is WI-6.5 in the plan.

## Behaviour

- **R1** The self-presence a hosted room sends a joining occupant MUST carry status code 170 next
  to 110. The presence other occupants receive about that occupant MUST NOT carry it.

## Design

`MucRoom` adds `MUC_STATUS.logged` (170) to the self-presence of every join. Nothing reads a
per-room setting, because Rocket.Chat has no room without history.

## Out of scope

- Status 170 in a configuration-change message (XEP-0045 section 10.2.1): rooms are not configured
  over XMPP yet (WI-6.3).
- The `muc#roominfo_logs` field of the room's disco#info extended form.
- Rooms hosted elsewhere: what the remote room sends is shown as it comes.

## Known defects

None.

## References

- XEP-0045 Multi-User Chat, sections 7.2.12 and 15.6.2 (status code 170).
- FMN Spiral 6 Service Instructions for Text-based Collaboration v6.0.0, SREQ-150.
