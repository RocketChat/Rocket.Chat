# A hosted room asks the integration layer before reflecting a message

- **Status:** accepted
- **Date:** 2026-12
- **Scope:** `src/muc/MucRoom.ts` (`handleGroupchatMessage`, `broadcastMessage`); [spec R12, R13](../spec.md)

## Decision

When a remote occupant writes to a room hosted here, the room awaits the integration layer's
decision before it reflects the message to any occupant. Messages from one room are decided one
after another, so they are reflected in the order they arrived; a decision that does not come in
time counts as a refusal. When it reflects a labelled message, the room sends it only to the
remote occupants whose domain the integration layer permits.

## Why

Today the room reflects a remote occupant's message to the other remote occupants before
Rocket.Chat sees it. A label must be checked against the sending server and against the room
before anyone receives the message, or a server not cleared for it could inject content that the
room then spreads.

### Alternatives rejected

- **Reflect first, retract on refusal.** Retraction is a request, not a guarantee: the content has
  already left.
- **Decide in parallel and reorder.** Reordering after the fact changes what occupants see; a
  serial queue per room is simpler and rooms are independent.

## Consequences

A room's remote messages wait on a broker round trip. One slow decision holds that room's later
messages until it returns or times out; other rooms are not affected.
