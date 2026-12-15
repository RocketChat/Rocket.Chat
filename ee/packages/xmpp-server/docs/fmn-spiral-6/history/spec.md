---
status: implemented
standards: [XEP-0045, XEP-0203, XEP-0359, XEP-0313, XEP-0059, XEP-0297, XEP-0082]
code: [src/muc/MucRoom.ts, src/muc/stanzas.ts, src/muc/archive.ts, src/muc/MucService.ts, src/iq/disco.ts, src/config.ts, src/service/XMPPServerService.ts, ../../../packages/models/src/models/Messages.ts]
tests: [src/muc/history.spec.ts, src/muc/archive.spec.ts, src/service/roomHistory.spec.ts]
---

# Spec: Room history and archive

## Summary

A remote user who joins a room hosted here receives its latest messages, each with its original time
and its archive id. Every message a hosted room sends carries that archive id. A remote user's client
can page through the room's archive (XEP-0313), forward or back from any message it has seen. Nothing
above the asking server's clearance is replayed or served, and every item keeps its label.

## Motivation

FMN Spiral 6 lists XEP-0313, 0297, 0059 and 0082 among the chatroom protocols (PRF-2), and asks that
complete dialogs with time-stamps be preserved (SREQ-85). The native project's accepted
[room-history](../../intents/room-history.md) intent asks for the same in two rounds: discussion
history on join first, then Message Archive Management. It has no spec or code yet. The plan builds
both here (WI-6.4), with that intent's constraints and
[ADR 0016](../../adr/0016-a-hosted-room-message-stanza-id-is-its-rocketchat-id.md) as input, and adds
what security labels need: each replayed or archived message keeps its label and is filtered by the
asking server's clearance (WI-6.2).

## Behaviour

- **R1** Every message a hosted room reflects or relays MUST carry
  `<stanza-id xmlns='urn:xmpp:sid:0' by='<room JID>' id='<archive id>'/>`, where the archive id is the
  message's Rocket.Chat `_id` (ADR 0016). For a message written in Rocket.Chat it is the message's
  `_id`. For a remote occupant's message it is the `_id` the message will be stored under (ADR 0014).
  When that id cannot be known before storing (no sender id, or the derived id is already taken), the
  reflection MUST carry no stanza id. A correction (XEP-0308) MUST carry none.
- **R2** A remote user joining a hosted room MUST receive, after every occupant's presence and their
  own, and before the subject, the room's latest messages, oldest first. The joiner receives at most
  20 messages, fewer when its `<history/>` asks for fewer by `maxstanzas`, `seconds` or `since`.
  When `maxchars` is given, the oldest messages MUST be left out until the rest fit. A request for
  none (`maxstanzas='0'` or `maxchars='0'`) MUST get none. Only messages people wrote are replayed:
  not system messages, hidden messages, or thread replies not shown in the room.
- **R3** Each replayed message MUST come from `<room JID>/<author's nick>` with
  `<delay xmlns='urn:xmpp:delay' from='<room JID>' stamp='<original time>'/>` and the stanza id of R1.
  Its text MUST be its current text.
- **R4** The replay MUST be read as the joining remote user: only what Rocket.Chat would show them,
  and, once messages carry labels, only what their server's clearance reaches. When that clearance
  cannot be read, only unlabelled messages MUST be replayed. A replayed message MUST carry its label
  while labels are on. A message whose label the joiner's server is not cleared for, or whose label
  cannot be encoded, MUST be left out.
- **R5** Each hosted room MUST advertise `urn:xmpp:mam:2` and answer archive queries (XEP-0313) sent
  to its bare JID by anyone it would let in (hosted-muc join rules), and only them; others MUST get
  `forbidden`, and a query to a room not hosted here `item-not-found`. A refused query MUST NOT be
  recorded as a refused join. Results MUST be sent as one `<result/>` message per item, each
  forwarding (XEP-0297) the message as the room sent it with its original time, oldest first within
  the page. They MUST be followed by the `<fin/>` result naming the first and last ids sent, and
  `complete='true'` when the archive has no more in the direction paged.
- **R6** A query MAY filter by `start` and `end` and page with RSM (XEP-0059) `max`, `after`,
  `before` and `<before/>` (the last page). A page holds 50 items unless `max` asks for fewer, and
  never more than 100. A filter or paging option this room does not support (`with`, `index`, any
  other field) MUST be refused with `feature-not-implemented`, a date or count it cannot read with
  `bad-request`, and a paging id that names no message of the room with `item-not-found`. A `get`
  query MUST be answered with the form of the supported filters.
- **R7** The archive MUST be read as R4 reads the history, for the server of the requester: each item
  keeps its label while labels are on (SREQ-1234, plan WI-6.2), and an item it is not cleared for,
  or whose label cannot be encoded, is left out. A paging id (`after`, `before`) that names a
  message the requester's server may not read MUST be answered `item-not-found`, as one naming no
  message is, so paging cannot tell that the message exists or when it was sent.

## Design

The room asks a new delegate, `roomHistory`, for the messages, then builds the stanzas itself, so the
history goes through the same label rules as live messages (`carriedLabel`, `authorizeDelivery`
once per distinct label). The service reads the messages with a new model method,
`Messages.findVisibleUserMessagesPage`, under the reader of the remote user's Rocket.Chat account,
whose ABAC attributes mirror their server's clearance (security-labels Q7). The same method pages by
time and id, so archive queries can use it.

A second delegate, `archiveIdOf`, gives the id a remote occupant's message will be stored under. The
service derives it from the room, the author and the sender's id (ADR 0014) before storing. The
reflection waits for it in turn with the room's other messages.

Archive queries are IQs to the room's bare JID, answered through the IQ registry (WI-6.1).
`answerArchiveQuery` reads the form and RSM set (`src/muc/archive.ts`), asks a third delegate,
`queryRoomArchive`, for the page, and sends the results before the `<fin/>`. The service pages
`findVisibleUserMessagesPage` by the paging message's time and id, fetching one more than asked to
tell whether the page is the last.

The native [hosted-muc](../../specs/hosted-muc.md) spec lists history on join as out of scope (its
Q2), and [message-deduplication](../../specs/message-deduplication.md) R7 assumes hosted rooms stamp
no ids. This spec changes both behaviours without editing those documents, which belong to the native
project.

## Out of scope

- A per-room or per-server history size. The intent fixes 20.
- History for occupants on this server's side: Rocket.Chat users read the room itself.
- History of rooms not hosted here (ADR 0008).

## Known defects

None.

## Open questions

- **Q1** Clients that support MAM still receive the join history, because a join cannot tell whether
  the client will query the archive. The intent expects them to join without history; that is the
  client's choice (`maxstanzas='0'`).
- **Q2** Should a remote user's own messages be served to them even above their server's clearance?
  R7 leaves them out like any other.

## References

- XEP-0045 sections 7.2.13 and 7.2.14 (discussion history); XEP-0203 (delayed delivery); XEP-0359
  (stanza ids); XEP-0313 (MAM); XEP-0059 (result set management).
- FMN Spiral 6 Service Instructions for Text-based Collaboration v6.0.0: PRF-2, SREQ-85, 1234.
- [room-history](../../intents/room-history.md) intent; ADR 0008, 0014, 0016.
