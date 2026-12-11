---
status: implemented
standards: [XEP-0424, XEP-0428, XEP-0334, XEP-0359]
code:
  [
    src/xml/retraction.ts,
    src/xml/namespaces.ts,
    src/handlers/parse.ts,
    src/iq/disco.ts,
    src/muc/stanzas.ts,
    src/muc/MucRoom.ts,
    src/muc/RemoteMucSession.ts,
    src/XMPPServer.ts,
    src/events.ts,
    src/service/XMPPServerService.ts,
    ../../../packages/core-typings/src/IMessage/IMessage.ts,
    ../../../packages/models/src/models/Messages.ts,
    ../../../packages/core-services/src/types/IXMPPServerService.ts,
    ../../../apps/meteor/ee/server/hooks/xmpp/index.ts,
    ../../../apps/meteor/server/lib/messages/deleteMessage.ts,
  ]
tests:
  [
    src/handlers/parse.spec.ts,
    src/iq/disco.spec.ts,
    src/muc/MucRoom.spec.ts,
    src/muc/RemoteMucSession.spec.ts,
    src/service/messageRetraction.spec.ts,
  ]
---

# Spec: Deleting messages over XMPP

## Summary

When the author deletes a message in a room federated over XMPP, the other side removes it too,
and an XMPP user's retraction removes their message in Rocket.Chat. XEP-0424 Message Retraction
carries it, in direct messages, rooms hosted here and remote rooms.

## Motivation

Edits already cross servers ([message-corrections](../../specs/message-corrections.md)); deletes
did not, so a deleted message stayed on the other side (hand test H10, 2026-12-09). FMN Spiral 6
neither requires nor forbids deleting: XEP-0424 is in no profile, SREQ-64 asks that servers log
events, and BA-121 leaves archiving to the mission SOP. The PM decided to support it on 2026-12-09
(DEVELOPMENT-PLAN.md). The native [message-retraction](../../specs/message-retraction.md) spec is a
draft with open questions; this spec builds it for the FMN profile without editing it, and answers
them below.

## Behaviour

- **R1** `urn:xmpp:message-retract:1` MUST be advertised in the server's and each hosted room's
  `disco#info`.
- **R2** When the author deletes a message that went to XMPP, a message of the same type and
  addressing MUST be sent with `<retract xmlns='urn:xmpp:message-retract:1' id='…'/>`, a XEP-0428
  `<fallback for='urn:xmpp:message-retract:1'/>`, a XEP-0334 `<store/>` hint and a body for
  clients without XEP-0424. The id is the message's own id in a direct message and in a room
  hosted here (where it is also its archive id, ADR 0016); in a remote room it is the archive id
  the room stamped on the message when it reflected it, or the message's own id when the room
  stamped none. The retraction carries the message's label and is withheld where the message
  was (security-labels R1, R10, R13).
- **R3** A retraction from the author of a message Rocket.Chat stores MUST delete it exactly as
  that author deleting it here would: the workspace's own delete settings decide whether a
  "message deleted" placeholder and its history stay (PM decision 2026-12-09; native Q1). The
  message is found by the id the sender gave it, by the archive id a room hosted here gave it, or
  by the archive id the remote room stamped on it. A retraction that carries a label is decided by
  it like any message (security-labels R7, R8); one without a label is accepted, since it only
  removes the author's own message (hand tests H14, H15: Gajim sends retractions unlabelled).
- **R4** A retraction naming a message of someone else, a message not in the room, or none at
  all MUST be ignored, and is never stored as a message. Every later copy of a retraction
  already applied changes nothing.
- **R5** Only the author's delete is sent. A moderator's or an administrator's delete stays
  local, and a retraction is applied only for its author (PM decision 2026-12-09; native Q3;
  XEP-0425 moderation is out of scope).
- **R6** A room hosted here MUST relay a retraction from an occupant to the other occupants, as
  it relays a correction, and gives it no archive id of its own. An unlabelled retraction of a
  labelled message is relayed with that message's label, so it reaches only the servers cleared
  for the message.

## Design

`src/xml/retraction.ts` builds and parses the element; `retractId` travels beside `replaceId`
through every send method, the hosted room's relay and both parsers. A retraction may come
without a body.

Outbound, the Meteor `afterDeleteMessage` hook calls `XMPPServer.retractMessage` for a message
written here and deleted by its author; the core delete now loads the room's `xmppFederation` so
the hook can see it. `retractMessage` sends through the same path as `sendMessage`, so the label
and withholding rules are shared. In a remote room, the author's own session sees the room
reflect each message; when the reflection carries the room's XEP-0359 stanza id, the session
reports it (`muc.remoteOwnMessageArchived`) and the service keeps it on the message as
`xmppRoomStanzaId` (native Q5: a field of its own, so `federation.eventId` keeps meaning
"inbound").

Inbound, `receiveMessage` hands a retraction to `applyRetraction` before any storing. It looks
the message up by the id derived from the room, the author and the retract id (ADR 0014), by
the retract id as the message's `_id` (a hosted room's archive id), and by the remote room's
event id, then calls `Message.deleteMessage` as the author, so callbacks, apps and clients see a
normal delete; the outgoing hook skips it because the message came from XMPP. A retraction of a
local user's message that reaches another local member's session in a remote room is dropped.

Native Q2: Rocket.Chat's delete permissions and time limits apply to deletes made here; an
inbound retraction is checked for authorship only, since the sender's server applies its own
rules (agent choice, a gap until confirmed). Native Q4: the three lookups also find messages
stored before ADR 0014. Native Q6: no lookup by origin id; the sender's id attribute is used, as
corrections do. Native R1 (an `<origin-id/>` on every outbound message) is not done: the `id`
attribute already is the message's `_id`.

Accepting an unlabelled retraction and relaying it under the retracted message's label (R3, R6)
comes from hand tests H14 and H15 (confirmed by the PM 2026-12-10). In a hosted room, clients
retract only when the room stamps occupant ids ([occupant-id](../occupant-id/spec.md)).

## Out of scope

- Moderated retraction (XEP-0425), in either direction.
- Retracting a message older than the other side's retention keeps; the other side decides.

## Known defects

None.

## Open questions

- **Q1** Native Q2 above: should Rocket.Chat's delete time limit also bound inbound retractions?
