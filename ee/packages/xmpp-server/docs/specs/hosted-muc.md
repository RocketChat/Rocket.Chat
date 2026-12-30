---
status: partial
standards: [XEP-0045]
adrs: [0006, 0008, 0009, 0012, 0015]
code:
  [
    src/muc/MucService.ts,
    src/muc/MucRoom.ts,
    src/muc/stanzas.ts,
    src/jid/normalize.ts,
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
    src/jid/normalize.spec.ts,
    src/XMPPServer.spec.ts,
    tests/integration/muc.spec.ts,
    tests/end-to-end/hosted-muc.spec.ts,
    tests/end-to-end/chat-states.spec.ts,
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
  service start, with its topic as subject and each Rocket.Chat member not banned from it as
  a virtual occupant (role `moderator` for the owner, `participant` otherwise). It is
  registered again whenever its Rocket.Chat settings change, so a switch between public
  channel and private group changes R3's listing and features at once, and a new topic is
  the subject the next newcomer receives.
- **R19** A topic change in Rocket.Chat is sent to every remote occupant as a `groupchat`
  message carrying the new `<subject/>` (XEP-0045 §8.1). It comes from the bare room JID,
  since the change has no occupant behind it. Registering the room again with an unchanged
  topic sends nothing.
- **R21** Deleting the room in Rocket.Chat closes it (XEP-0045 §10.9): every remote occupant
  receives, under their own nick, an `unavailable` presence with affiliation and role `none`
  carrying `<destroy/>`, and the room is unregistered from the core, so it is no longer
  listed and `disco#info` answers `item-not-found` ([service-discovery R4, R6](service-discovery.md)).
  The room closes before its messages and members are deleted, so nothing an occupant sends
  meanwhile is stored. A join still being admitted when the room closes is refused with
  `forbidden`.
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
  running the room-leave callbacks, unless the subscription is banned (R20).
- **R9** Removing a remote member on the Rocket.Chat side kicks them (XEP-0045 §8.2) from
  every nick they occupy the room under, whatever letter case their server sent their JID in:
  they first receive their own `unavailable` presence with status codes 307 and 110, and then
  the remaining remote occupants receive it with status code 307.
- **R20** Banning a member on the Rocket.Chat side removes them if they are an occupant, from
  every nick as in R9 (XEP-0045 §9.1): a remote member receives their own `unavailable`
  presence with status codes 301 and 110 and affiliation `outcast`, and the remaining remote
  occupants receive it with 301, for a local member as for a remote one. A message or
  correction the room accepts from a remote member after the ban, before their removal
  reaches it, is neither stored nor applied, and their banned subscription outlives their
  leaving, so R4 keeps refusing them with `forbidden`, a join of theirs still being admitted
  when the ban arrives included.
- **R10** Removing or a leave by a local member broadcasts their `unavailable` presence to
  remote occupants.
- **R16** A local member added to the room by a local user, or joining it in Rocket.Chat,
  after the room is registered MUST be published as an occupant: every remote occupant
  receives their presence from `<room>@<MUC domain>/<username>`, with role `moderator` for
  the owner and `participant` otherwise (XEP-0045 §7.2.2).
- **R22** A remote occupant MUST be removed from every hosted room they occupy under a real JID
  (XEP-0045 §18.1.2), whatever letter case their server sent its localpart and domain in but
  with its resource as sent, when any error `presence` comes from that JID; when an error
  `message` from it carries `gone`, `internal-server-error`, `item-not-found`, `jid-malformed`,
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
- **R23** A Rocket.Chat member published as an occupant (R2, R16) under a nick a remote
  occupant holds MUST take the nick. The remote occupant MUST be removed first: they receive
  their own `unavailable` presence with status codes 110 and 307, and the other remote
  occupants receive it with 307 (XEP-0045 §8.2). Their Rocket.Chat subscription stays, so
  they can join again under another nick; the taken one is refused as R5 says.

**Invitations**

- **R11** A remote JID added as a member, at creation or later by a local user, receives a
  mediated invitation (XEP-0045 §7.8.2) from the room on behalf of the inviter and holds a
  subscription from that moment, which is what admits them under R4.
- **R12** A JID cannot be added to a room that is not an XMPP hosted room, whether listed
  when the room is created or added later; the API answers
  `error-xmpp-users-in-non-xmpp-rooms`.

**Messages**

- **R13** A `groupchat` message with a body from a current occupant (identified by their
  real JID) is reflected to every remote occupant, the sender included (XEP-0045 §7.4),
  under the occupant's nick with the original id and the chat state the occupant put on it,
  if any, and stored in the Rocket.Chat room with the occupant's user as author, renamed to
  their nick. A `groupchat` without a body that carries a chat state is reflected the same
  way but not stored; one that carries none is dropped ([chat-states R4, R9,
  R11](chat-states.md)). While chat states are off ([chat-states R12](chat-states.md)), a
  message with a body is still reflected, without its chat state, and a chat state alone is
  reflected to no one.
- **R14** A message saved by a local member is sent to every remote occupant as a `groupchat`
  from `<room>/<username>` with the message `_id` as id, carrying `<active/>` unless chat
  states are off ([chat-states R11, R12](chat-states.md)). Edits are sent as corrections
  ([message-corrections](message-corrections.md)), carrying `<active/>` the same way.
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
only: a kick or a ban is the echo of a removal, and an unreachable or displaced occupant keeps
their membership)
and `muc.messageReceived`, and exposes
`registerHostedRoom`, `addHostedRoomMember`, `removeHostedRoomMember` and
`inviteToHostedRoom` to the Rocket.Chat server's hooks. Flows are drawn in
[architecture.md](../architecture.md#message-flow-end-to-end).

## Out of scope

Parts of XEP-0045 not implemented:

- Room configuration forms (§10), owner and admin IQ, affiliations beyond what disco reports.
- Moderation initiated from the XMPP side: kick, ban, voice, role changes.
- Pinging idle occupants to find ghosts (XEP-0045 §18.1.2 MAY, XEP-0199): R22 acts only on
  failures that traffic to the occupant reveals.
- Discussion history on join (§7.2.13, §7.2.14): the newcomer receives no backlog.
- Room passwords, nick changes (status 303), and an owner destroying the room over XMPP
  (§10.9): only a deletion in Rocket.Chat closes it (R21).
- Private messages between occupants (§7.5), subject changes from occupants (§8.1):
  `muc.subjectChanged` is declared but never emitted.
- Invitation declines (§7.8.2 decline) and direct invitations from a hosted room: rooms
  send mediated invites only.
- Rooms that are Rocket.Chat teams or discussions.
- Membership changes to the Rocket.Chat room by remote moderators.

## Known defects

None.

## Open questions

- **Q1** Should a kick carry the reason given in Rocket.Chat? `MucRoom.kick` accepts one and
  ignores it.
- **Q2** Should the room send history on join from Rocket.Chat's message history, or is that
  a job for MAM (pending triage)?
- ~~**Q3** How is a nick clash between an XMPP occupant and a Rocket.Chat member settled
  (D5)?~~ Answered by R23: the occupant is removed with status 307 when the member arrives.

## References

- XEP-0045 §6 (discovery), §7.2 (entering), §7.4 (exiting), §7.8 (invitations), §8.2 (kick)
- [ADR 0008](../adr/0008-only-dedicated-xmpp-rooms-are-exposed.md),
  [ADR 0009](../adr/0009-one-remote-muc-session-per-local-member.md)
