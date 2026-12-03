---
status: partial
standards: [XEP-0045]
adrs: [0006, 0008, 0009, 0012, 0015]
code:
  [
    src/muc/MucService.ts,
    src/muc/MucRoom.ts,
    src/muc/stanzas.ts,
    src/xml/errors.ts,
    src/iq/disco.ts,
    src/XMPPServer.ts,
    src/service/XMPPServerService.ts,
    apps/meteor/ee/server/hooks/xmpp/index.ts,
    apps/meteor/server/lib/e2e/beforeCreateRoom.ts,
    apps/meteor/client/navbar/NavBarPagesGroup/actions/CreateChannelModal.tsx,
  ]
tests:
  [
    src/muc/MucRoom.spec.ts,
    src/muc/MucService.spec.ts,
    src/muc/stanzas.spec.ts,
    src/xml/errors.spec.ts,
    tests/integration/muc.spec.ts,
    tests/end-to-end/hosted-muc.spec.ts,
  ]
---

# Spec: Hosted rooms

## Summary

A Rocket.Chat channel or group created as **XMPP Federated** is a Multi-User Chat room on
`conference.<domain>`. Remote XMPP users join it as occupants; Rocket.Chat members appear to
them as occupants too. Messages flow both ways and membership is mirrored both ways.

## Motivation

Group conversations are where federation matters most, and MUC is the only room protocol
every XMPP client speaks. Hosting the room on the Rocket.Chat side keeps membership and
history in Rocket.Chat and lets remote users join with nothing but a room address.

## Behaviour

**Room lifecycle**

- **R1** A room created with the XMPP Federated toggle is stamped
  `xmppFederation: { role: 'host-muc', muc: '<escaped name>@<MUC domain>', origin: <domain> }`.
  No other room is reachable on the MUC domain ([ADR 0008](../adr/0008-only-dedicated-xmpp-rooms-are-exposed.md)).
  Creating one is refused while XMPP federation is not enabled, and when it would also be
  Matrix federated, encrypted, read-only or broadcast. A workspace that forces encryption
  on private rooms does not apply it to XMPP federated groups.
- **R18** ABAC treats the room as it treats a Matrix federated room, since it cannot evaluate
  remote occupants: the room never carries ABAC attributes, so creating it with attributes or
  assigning some later is refused with `error-abac-federated-room-attributes`, and ABAC
  enforcement never locks it, so it can be created, joined and written to while enforcement
  is on. The creation modal turns ABAC-managed off while XMPP Federated is on.
- **R2** The room is registered with the protocol core when it is created and again on every
  service start, with its topic as subject and each Rocket.Chat member as a virtual occupant
  (role `moderator` for the owner, `participant` otherwise). It is registered again whenever
  its Rocket.Chat settings change, so a switch between public channel and private group
  changes R3's listing and features at once, and a new topic is the subject the next
  newcomer receives.
- **R3** Public channels are listed by `disco#items` on the MUC domain and describe themselves
  as `muc_public`/`muc_open`; private groups are unlisted and `muc_hidden`/`muc_membersonly`
  ([service-discovery R4, R5](service-discovery.md)).

**Joining and leaving**

- **R4** A join presence to `<room>@<MUC domain>/<nick>` is admitted when the room exists and
  either the room is a public channel or the occupant's bare JID already holds a
  subscription (was invited). Otherwise it is refused: `registration-required` for a private
  group, `forbidden` when the room does not exist, the occupant is banned, or a user other
  than a remote XMPP user holds the occupant's bare JID as username, since no record can be
  kept for them ([addressing R11](addressing.md)).
- **R5** A nick already used by a different JID is refused with `conflict`.
- **R6** On admission the newcomer receives the presence of every other occupant, every
  other remote occupant receives the newcomer's presence, the newcomer receives their own
  presence once, with status code 110, and then the room subject. Status 201 is never sent.
- **R7** An admitted remote occupant becomes a member of the Rocket.Chat room: their user
  record is created or refreshed, renamed to their nick ([addressing R10](addressing.md)),
  and a subscription created, unless one exists.
- **R8** An `unavailable` presence from an occupant removes them from the room, is broadcast
  to the remaining remote occupants, and removes their Rocket.Chat subscription without
  running the room-leave callbacks.
- **R9** Removing a remote member on the Rocket.Chat side kicks them: the remaining remote
  occupants receive their `unavailable` presence with status code 307.
- **R10** Removing or a leave by a local member broadcasts their `unavailable` presence to
  remote occupants.
- **R16** A local member added to the room by a local user, or joining it in Rocket.Chat,
  after the room is registered MUST be published as an occupant: every remote occupant
  receives their presence from `<room>@<MUC domain>/<username>`, with role `moderator` for
  the owner and `participant` otherwise (XEP-0045 §7.2.2).
- **R19** A remote occupant MUST be removed from every hosted room they occupy under a real JID
  (XEP-0045 §18.1.2) when any error `presence` comes from that JID; when an error `message`
  from it carries `gone`, `internal-server-error`, `item-not-found`, `jid-malformed`,
  `recipient-unavailable`, `redirect`, `remote-server-not-found`, `remote-server-timeout` or
  `service-unavailable`; or when a stanza the room sends to it is dropped because its server
  cannot be connected to. Every error presence, and the conditions `internal-server-error`,
  `jid-malformed` and `service-unavailable`, go beyond §18.1.2's list, as Prosody and ejabberd
  do: a server whose user's resource is gone answers a groupchat message with
  `service-unavailable` (RFC 6121 §8.5.3.2.1). The remaining remote occupants receive the
  removed occupant's `unavailable` presence with status code 333 and no 307 (XEP-0045 §11.1).
  The removed occupant's Rocket.Chat subscription stays, so they can join again as R4 admits an
  invited member. A closed S2S connection removes nobody: peers close idle streams (RFC 6120
  §4.6.3), and a removal waits for one of the triggers above. Neither does a stanza this server
  abandons because it is stopping.

**Invitations**

- **R11** A remote JID added as a member, at creation or later by a local user, receives a
  mediated invitation (XEP-0045 §7.8.2) from the room on behalf of the inviter and holds a
  subscription from that moment, which is what admits them under R4.
- **R12** A JID cannot be added to a room that is not an XMPP hosted room; the API answers
  `error-xmpp-users-in-non-xmpp-rooms`.

**Messages**

- **R13** A `groupchat` message with a body from a current occupant (identified by their
  real JID) is reflected to every remote occupant, the sender included (XEP-0045 §7.4),
  under the occupant's nick with the original id, and stored in the Rocket.Chat room with the occupant's user as author,
  renamed to their nick.
- **R14** A message saved by a local member is sent to every remote occupant as a `groupchat`
  from `<room>/<username>` with the message `_id` as id. Edits are sent as corrections
  ([message-corrections](message-corrections.md)).
- **R15** Local members receive remote messages through Rocket.Chat only; no stanza is ever
  sent to a virtual occupant.
- **R17** Every message and presence addressed to the MUC domain stays with the rooms; none
  is taken for a direct message or a contact's presence. A message other than `groupchat` to
  an existing room is answered `feature-not-implemented`, any message to a room that does
  not exist `item-not-found`. A presence other than a join or a leave is ignored, and an
  error stanza is never answered.

## Design

`MucService` is the registry (`<localpart>` to `MucRoom`) and routes stanzas addressed to the
MUC domain. `MucRoom` is the state machine: occupants keyed by nick with an `isLocal` flag,
join authorization through the `authorizeMucJoin` delegate, presence fan-out to remote
occupants only, groupchat reflection. The service implements the delegate against the
rooms and subscriptions collections, handles `muc.occupantJoined`, `muc.occupantLeft` (left
only: a kick is the echo of a removal, and an unreachable occupant keeps their membership)
and `muc.messageReceived`, and exposes
`registerHostedRoom`, `addHostedRoomMember`, `removeHostedRoomMember` and
`inviteToHostedRoom` to the Meteor hooks. Flows are drawn in
[architecture.md](../architecture.md#message-flow-end-to-end).

## Out of scope

Parts of XEP-0045 not implemented:

- Room configuration forms (§10), owner and admin IQ, affiliations beyond what disco reports.
- Moderation other than kick: ban, voice, role changes initiated from the XMPP side.
- Pinging idle occupants to find ghosts (XEP-0045 §18.1.2 MAY, XEP-0199): R19 acts only on
  failures that traffic to the occupant reveals.
- Discussion history on join (§7.2.13, §7.2.14): the newcomer receives no backlog.
- Room passwords, nick changes (status 303), room destruction (§10.9).
- Private messages between occupants (§7.5), subject changes from occupants (§8.1):
  `muc.subjectChanged` is declared but never emitted.
- Invitation declines (§7.8.2 decline) and direct invitations from a hosted room: rooms
  send mediated invites only.
- Rooms that are Rocket.Chat teams or discussions.
- Membership changes to the Rocket.Chat room by remote moderators.

## Known defects

### D1 Kicked XMPP users are not told they were removed

When Rocket.Chat removes an XMPP user from a room it hosts, the other occupants get the
`unavailable` presence with status 307 but the removed user does not. Their client keeps
showing them in the room. Where: `MucRoom.kick` deletes the occupant before building the
recipients list. Test: `hosted-muc.spec.ts`, "tells the kicked XMPP user they were removed".

### D3 A new topic does not reach occupants already in the room

XEP-0045 §8.1 has the room send every occupant a message carrying the new `<subject/>` when
it changes. A topic changed in Rocket.Chat becomes the subject only for whoever joins next
(R2); occupants already in the room keep the old one. Where: `MucRoom.setSubject` stores the
subject without broadcasting it. Test: `hosted-muc.spec.ts`, "tells occupants already in
the room about a new topic".

### D4 A deleted room keeps running until the service restarts

Deleting a hosted room in Rocket.Chat leaves it registered with the protocol core. Remote
occupants still in it keep exchanging messages through our server, a public one stays
listed by `disco#items` ([service-discovery R4](service-discovery.md)) and `disco#info`
still describes it instead of answering `item-not-found` ([service-discovery R6](service-discovery.md)).
New joins are refused, since no Rocket.Chat room hosts the JID. Where: nothing calls
`mucDestroyRoom` when a room is deleted, and `MucService.destroyRoom` only drops the room
from the registry: the fix must also send each occupant the unavailable presence carrying
`<destroy/>` (XEP-0045 §10.9), or their clients keep a dead room. Test: `hosted-muc.spec.ts`,
"closes the room when it is deleted in Rocket.Chat".

### D5 A Rocket.Chat member takes the nick of an XMPP occupant

Rocket.Chat members occupy the room under their username (R2). When a Rocket.Chat user is
added to a room where an XMPP occupant already holds that name as nick, the member replaces
the occupant in the roster without a word: the XMPP user stops receiving the room's messages
and presence, their own messages are dropped as coming from a non-occupant, and their client
takes the newcomer's messages for reflections of its own. R5's conflict check only guards
XMPP joins. Where: `MucRoom.addLocalOccupant`. How to settle the clash is Q3. Test:
`hosted-muc.spec.ts`, "never leaves an XMPP occupant unaware that a Rocket.Chat member took
their nick".

### D6 An XMPP user listed when a room is created joins any room

R12 holds for members added to an existing room, not for the member list a room is created
with: an XMPP user Rocket.Chat already knows becomes a member of a room that is not XMPP
federated, where nothing reaches them. A JID Rocket.Chat has not seen names no user and is
silently left out. Where: room creation subscribes its members through
`createUsersSubscriptions` in `apps/meteor/server/lib/rooms/createRoom.ts`, whose hooks do
not include the XMPP check, which runs only in `beforeAddUsersToRoom`. Test:
`hosted-muc.spec.ts`, "refuses JIDs listed when creating a group that is not
XMPP-federated".

### D7 Banning an XMPP occupant neither removes them nor keeps them out

A ban in Rocket.Chat keeps the subscription with status `BANNED`, which R4 refuses on the
next join. An XMPP user who is an occupant when banned stays in the room: their messages
are still stored and relayed, and they keep receiving the room's messages. When they later
leave, the leave removes their membership as R8 asks, which deletes the banned subscription
with it, so their next join is judged as a non-member's: a public channel admits it and a
private group refuses it with `registration-required` rather than `forbidden`. Where: the
XMPP hooks in `apps/meteor/ee/server/hooks/xmpp/index.ts` act on removals but not on
`afterBanFromRoomCallback`, and `XMPPServerService.onHostedOccupantLeft` removes any
subscription. A fix removes the occupant on a ban, with status 301 (XEP-0045 §9.1), and
leaves a banned subscription in place when they leave. Test: `hosted-muc.spec.ts`, "removes
a banned XMPP occupant and keeps them out after they leave".

## Open questions

- **Q1** Should a kick carry the reason given in Rocket.Chat? `MucRoom.kick` accepts one and
  ignores it.
- **Q2** Should the room send history on join from Rocket.Chat's message history, or is that
  a job for MAM (pending triage)?
- **Q3** How is a nick clash between an XMPP occupant and a Rocket.Chat member settled
  (D5)? Either an XMPP join is refused with `conflict` under any Rocket.Chat username, which
  costs a user lookup per join, or the occupant is removed with status 307 when the member
  arrives.

## References

- XEP-0045 §6 (discovery), §7.2 (entering), §7.4 (exiting), §7.8 (invitations), §8.2 (kick)
- [ADR 0008](../adr/0008-only-dedicated-xmpp-rooms-are-exposed.md),
  [ADR 0009](../adr/0009-one-remote-muc-session-per-local-member.md)
