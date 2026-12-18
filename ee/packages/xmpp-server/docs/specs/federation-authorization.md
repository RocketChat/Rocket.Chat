---
status: draft
standards: [RFC 6120, RFC 6121, XEP-0045, XEP-0172]
adrs: [0006]
code: []
tests: []
---

# Spec: Federation authorization

## Summary

An administrator decides which people may talk across the federation boundary, not only
which servers. A Rocket.Chat user federates only while one of their roles grants the
federation permission; without it they cannot reach an XMPP user, and to XMPP users their
address looks like one nobody holds. An XMPP user federates only while their domain passes
the allow and deny lists. Taking a domain off the lists suspends every conversation with it:
nothing is sent or accepted, the rooms and DMs stay, their history shows when the suspension
began and ended, and local members keep talking.

## Motivation

[Intent: per-identity federation authorization](../intents/federation-authorization.md).
Today only the domain is checked, so any local user can message any JID on an allowed domain
and the other way round. Defense and coalition deployments need to name the people.

## Behaviour

In this spec, **the permission** is `access-federation`, the one Matrix federation reads (R1). **An unauthorized
user** is a user of this server who does not hold it. **A refused domain** is one the allow
and deny lists refuse ([addressing R5](addressing.md)). **An XMPP room** is a room stamped
`xmppFederation`, of any role.

**The permission**

- **R1** A user of this server holds the permission while one of their roles grants
  `access-federation`, the permission that gates Matrix federation, read as Matrix
  federation reads it: from the roles the user holds across the workspace, so a role held
  in one room grants nothing. A role that may federate over Matrix may federate over XMPP,
  and no permission tells the two apart. It MUST be read each time the user would federate: on every operation of R2 to R7 and for
  every stanza addressed to them (R9). Granting or removing it, on a role or by giving or
  taking a role, a role synced from LDAP or SAML included, takes effect without a restart of
  the service (a Rocket.Chat decision, Q1).
- **R30** A deactivated user of this server MUST be treated as an unauthorized user in
  every requirement of this spec, whatever their roles grant. Deactivating a user acts as
  losing the permission does in R6, R7, R8 and R42: they stop being an occupant of hosted
  rooms, their sessions leave remote rooms, their DM partners receive their `unavailable`,
  and their subscriptions stay. Reactivating a user who
  holds the permission acts as holding it again does (a Rocket.Chat decision, Q14).

**What an unauthorized user cannot do**

- **R2** An unauthorized user who opens a DM by typing a bare JID MUST be refused with the API
  error `error-not-authorized-federation` (R35), whether or not the JID already has a user
  record. No user record and no room
  is created ([direct-messages R7](direct-messages.md);
  [ADR 0006](../adr/0006-remote-users-are-local-users-keyed-by-bare-jid.md)).
- **R3** An unauthorized user who adds a JID to a hosted room, listing it when the room is
  created or adding it later, MUST be refused with the same API error. No user record and no
  subscription is created, and no invitation is sent
  ([hosted-muc R11](hosted-muc.md)).
- **R35** An unauthorized user MUST NOT create an XMPP room, join one, or be added to one
  by someone else, whatever the room's role: the API refuses with
  `error-not-authorized-federation`, the error Matrix federation gives a user without the
  permission, and no room and no subscription is created. Memberships they already hold
  stay (R8), which is what R4, R6 and R7 are about (a Rocket.Chat decision, as Matrix
  federation does, Q5).
- **R4** A message an unauthorized user saves in an XMPP room, whatever the room's role, is
  stored in Rocket.Chat and MUST NOT be sent to any XMPP entity, and neither is a later edit
  of it. It is not sent once the user holds the permission again either
  ([direct-messages R5](direct-messages.md), [hosted-muc R14](hosted-muc.md),
  [remote-muc R8](remote-muc.md); as [addressing R13](addressing.md) treats a user with no
  JID).
- **R41** Each time R4 keeps a message or an edit from being sent, its author MUST be shown
  a notice that it was not sent because they are not allowed to federate. The notice is
  ephemeral: only the author sees it, it is not stored, and it is gone on reload. No system
  message is posted in the room (a Rocket.Chat decision, Q12).
- **R5** No other stanza MUST be sent on behalf of an unauthorized user, but the
  `unavailable` of R42: no presence to
  their DM partners ([presence R1](presence.md)), no answer to a subscription request
  other than the one R33 gives, no chat state, receipt, retraction or file link. What they
  do in Rocket.Chat stays in Rocket.Chat.
- **R6** An unauthorized user MUST NOT be an occupant of a hosted room. They are left out
  when the room is registered ([hosted-muc R2](hosted-muc.md)) and are not published when
  they are added to it or join it ([hosted-muc R16](hosted-muc.md)). When a member who is an
  occupant loses the permission, the remote occupants MUST receive their `unavailable`
  presence as [hosted-muc R10](hosted-muc.md) sends it for a member who leaves; when they
  hold it again they MUST be published as hosted-muc R16 publishes a new member
  (XEP-0045 §7.14, §7.2.2).
- **R7** An unauthorized user MUST have no session in a remote room. They are not joined
  when they are added to a mirrored channel, on service start, or by saving a message in it
  ([remote-muc R3, R4, R8](remote-muc.md)). When a member with a session loses the
  permission, the session MUST leave the room with an `unavailable` presence
  (XEP-0045 §7.14). When they hold it again, they MUST be joined into the room of every
  mirrored channel they are a member of, as [remote-muc R3](remote-muc.md) joins a member
  added later; a join that fails is handled as [remote-muc R5](remote-muc.md) says.
- **R42** When a local user loses the permission while presence is enabled
  ([presence R5](presence.md)), an `unavailable` presence MUST be sent from their bare JID
  to the `with` JID of every XMPP DM room they are in, so no partner keeps showing them
  online. It is the last stanza sent on their behalf. When they hold the permission again,
  their current presence MUST be sent to the same partners, as [presence R1](presence.md)
  sends a change of status. Neither is sent to a partner on a refused domain (R15) (a
  Rocket.Chat decision, Q12; RFC 6121 §4.5).
- **R8** Losing the permission MUST NOT remove the user from any XMPP room or DM: their
  subscriptions stay as they are. As a member they keep reading what Rocket.Chat stores in
  those rooms, including what remote users post in a hosted room and what other members'
  sessions bring in from a remote room.

**Stanzas addressed to an unauthorized user**

- **R9** A stanza addressed to the bare or a full JID of an unauthorized user MUST be
  answered, or left unanswered, exactly as the same stanza addressed to a username that does
  not exist, and it creates or changes nothing: no user record, no room, no subscription, no
  stored message, no status, no typing indicator. An unauthorized user never gets
  `forbidden` or any answer a username nobody holds would not get, since a distinct answer
  tells a prober who holds the permission (RFC 6121 §8.5.1). R10 to R13, R31 and R33 say what that
  answer is.
- **R10** A `<message/>` of type `chat` or `normal` with a `<body/>`, addressed to a bare
  or a full JID at the server domain that names no user who can chat over XMPP, MUST be
  answered with `service-unavailable` (type `cancel`), from the address it was sent to,
  carrying the message's id ([s2s-connectivity R13](s2s-connectivity.md)). Such an address
  is one whose username does not exist, one that addresses no one under
  [addressing R1](addressing.md), one of a user who has no JID
  ([addressing R13](addressing.md)), one of a deactivated user, and one of an unauthorized
  user. A message to a deactivated user is no longer stored in their DM. The answer MUST be the
  same in every one of these cases, so that it tells them apart from each other in nothing,
  and nothing is stored: no message, no user record, no DM room. A message of type `error`
  is never answered (RFC 6120 §8.3.1). [direct-messages R2](direct-messages.md), which drops
  a message to an unknown username, and its Q2 change in the same PR as the code (a
  Rocket.Chat decision, among the two answers RFC 6121 §8.5.1 allows; RFC 6120 §8.3.3.19).
- **R31** Every other `<message/>` addressed to an address R10 names, whatever its type but
  `error` and with or without a `<body/>`, MUST be answered as R10 answers: an invitation,
  a chat state, a receipt, a `headline`, a `groupchat`. It has no other effect: no room, no
  user record, no indicator. [chat-states R5](chat-states.md) keeps its meaning, that a
  chat state to a username that does not exist has no effect, but its words "answered with
  no error" change for that case in the same PR as the code; a chat state to an existing
  user from a JID that is not their DM partner is still not answered (a Rocket.Chat
  decision, Q3; RFC 6121 §8.5.1).
- **R11** An IQ `get` or `set` addressed to an unauthorized user MUST be answered
  `service-unavailable` (type `cancel`), as [s2s-connectivity R12](s2s-connectivity.md),
  [service-discovery R8](service-discovery.md) and [chat-states R6, R14](chat-states.md)
  answer one to a username that does not exist, whoever asks, their DM partner included. A
  ping is still answered with a result, as [ping R1](ping.md) answers it for any JID at the
  domain (RFC 6121 §8.5.1).
- **R12** A `<presence/>` without a type or of type `unavailable`, addressed to an
  unauthorized user, MUST be ignored: it is not answered and changes no remote user's status
  ([presence R2](presence.md); RFC 6121 §8.5.1).
- **R33** A `<presence type='subscribe'/>` addressed to an unauthorized user MUST be
  answered with `unsubscribed` and nothing else, as [presence R3](presence.md) answers one
  to a username that does not exist, even when the sender shares a DM with them: no
  `subscribed` and no `subscribe` of our own follows. A `probe` addressed to them MUST be
  handled as one to a username that does not exist: not answered today
  ([presence R4](presence.md)), and answered `unsubscribed` once
  [chat-states R15](chat-states.md) is in force. With presence off, neither is answered
  ([presence R5](presence.md)). The intent's "presence is ignored" holds for R12 only: an
  answer that differs from a missing account's would tell a prober who is unauthorized (a
  Rocket.Chat decision, Q2; RFC 6121 §4.3.2, §8.5.1).
- **R13** A MUC invitation addressed to an unauthorized user, mediated or direct, MUST
  create no user record for the inviter and no mirrored channel, add the invitee to no room
  and start no join ([remote-muc R1, R2](remote-muc.md)). It is answered as R31 says.

**Refused domains**

- **R14** Nothing a refused domain itself sends MUST leave a user record, a room, a subscription or
  a stored message. Its connection is refused before any stanza of it is dispatched: by the
  stream error `policy-violation`, a failed SASL exchange or a failed dialback exchange
  ([s2s-connectivity R2, R4, R5, R6](s2s-connectivity.md); RFC 6120 §4.9.3.14). A domain
  that authenticated before the lists changed loses its connections when they change
  ([configuration-and-lifecycle R6](configuration-and-lifecycle.md)).
- **R15** A stanza addressed to a JID on a refused domain MUST NOT be sent, and no DNS
  lookup or connection to that domain is made for it. This holds for every stanza: a
  message, a correction, a presence, an invitation, a join or a leave, a kick or a ban, an
  answer and an error (a Rocket.Chat decision).
- **R16** A user who opens a DM by typing a JID on a refused domain, when they have no DM
  with that JID yet, MUST be refused with the API error `error-xmpp-domain-not-allowed`. No user record and no room is
  created.
- **R17** A user who adds a JID on a refused domain to a hosted room MUST be refused with
  the same API error, whether the JID is listed when the room is created, in which case the
  room is not created, or added later. No user record and no subscription is created and the
  JID receives no invitation ([hosted-muc R11, R12](hosted-muc.md)).
- **R34** The lists decide which domains this server connects to and accepts connections
  from, and nothing else. An account on a refused domain that reaches us through an
  allowed one MUST be handled as any other account: a message it posts in a remote room on
  an allowed domain is stored under the record [remote-muc R6](remote-muc.md) gives its
  author, the record of its real JID when the room discloses it, and an invitation from
  that room naming it as inviter is handled as [remote-muc R1](remote-muc.md) says. The
  user record this creates changes nothing in R15 to R17: nothing is sent to that account's
  domain, and no DM with it can be opened (a Rocket.Chat decision, Q4).

**Hosted public channels**

- **R18** A hosted public channel MUST admit a join from any JID on a domain the lists
  allow, as [hosted-muc R4](hosted-muc.md) says; no room carries a list of its own, and
  remote JIDs hold no permission to check. A room that needs its own member list is a
  private group, entered by invitation ([hosted-muc R4, R11](hosted-muc.md);
  XEP-0045 §7.2.6).

**Display names**

- **R19** The `subscribe` the server sends on behalf of a local user
  ([presence R3](presence.md)) MUST carry
  `<nick xmlns='http://jabber.org/protocol/nick'/>` with the user's Rocket.Chat name, or
  their username when they have no name. A presence that is not a subscription request MUST
  NOT carry it (XEP-0172 §3, §4.1).
- **R36** Every `chat` message with a body sent on behalf of a local user to a DM partner,
  a correction included ([direct-messages R5, R9](direct-messages.md)), MUST carry the same
  `<nick/>` as R19, so a name the user changes reaches the partner with their next message.
  A message without a body carries none. Sending it on every message departs from the
  SHOULD of XEP-0172 §4.2, which puts it on the first message to a contact only: the server
  keeps no record of what a partner already knows. direct-messages R5 changes in the same
  PR as the code (a Rocket.Chat decision, Q6; XEP-0172 §3, §4.2).
- **R37** A `<nick/>` that is not empty, on a `chat` or `normal` message from a remote user
  that is stored ([direct-messages R1](direct-messages.md)) or on a `subscribe` from a
  remote user who has a user record, MUST become that user's display name. The latest name
  a remote user gave wins, wherever they gave it: this `<nick/>`, or the nick they were last
  seen under in a room ([addressing R10](addressing.md)). A stanza that is refused or
  answered as R9 says renames no one, a `subscribe` creates no record, and a `<nick/>` on a
  `groupchat` message is not read, since a room's occupants are named by their nick. The
  username stays the bare JID, which is what tells apart two users who give the same name
  (XEP-0172 §7). addressing R10 changes in the same PR as the code, which also adds an ADR
  that supersedes [ADR
  0015](../adr/0015-remote-room-occupants-are-the-user-their-disclosed-jid-names.md),
  keeping its decision but for "a DM never renames anyone" (a Rocket.Chat decision, Q6;
  XEP-0172 §3, §5).
- **R38** On the XMPP side a user's Rocket.Chat name is their nickname and their username
  is their JID, for local users as for remote ones
  ([addressing R1, R3, R10](addressing.md)). A local member MUST occupy a hosted room, and
  join a remote room, under their name as nick, or under their username when they have no
  name: remote occupants see `<room>@<MUC domain>/<name>`, and the member's messages come
  from it. [hosted-muc R2, R14, R16](hosted-muc.md), [remote-muc R2](remote-muc.md) and
  [chat-states R7](chat-states.md), which put the username there, change in the same PR as
  the code, which also adds an ADR that supersedes
  [ADR 0009](../adr/0009-one-remote-muc-session-per-local-member.md), keeping its decision
  but for the nick. R39 and R40 say what happens when the name cannot be the nick and when
  it changes (a Rocket.Chat decision, Q7; XEP-0045 §7.2).
- **R39** A local member MUST occupy a room under their username instead of their name
  when the name cannot be their nick there:
  - it is longer than 1023 bytes or holds nothing but whitespace;
  - in a hosted room, another occupant, local or remote, already holds it as nick when the
    member would be published. Of local members who share a name when the room is
    registered ([hosted-muc R2](hosted-muc.md)), the one who has been a member longest
    keeps it;
  - a remote room refuses their join with `conflict`: the join is sent once more under the
    username, and a refusal of that one is a failed join
    ([remote-muc R5](remote-muc.md)).

  A member never takes their name from a remote occupant who holds it. Their username is
  another matter: a remote occupant who holds it as nick is removed and the member takes
  it, as [hosted-muc R23](hosted-muc.md) says (a Rocket.Chat decision, Q15; XEP-0045
  §7.2.8).
- **R40** When a local user's name changes, their nick MUST change at once in every room
  they occupy, as Matrix federation sends a changed display name to its rooms. The remote
  occupants of a hosted room receive the member's `unavailable` presence from the old nick,
  with status code 303 and the new nick in `<item/>`, and then their presence from the new
  nick. In a remote room the member's session sends its presence to
  `<room JID>/<new nick>`, and a `conflict` in answer puts it under the username (R39). A
  new name that cannot be the nick puts the member under their username the same way, and
  a member already under their username whose new name can be the nick takes it. The entry
  "nick changes (status 303)" under Out of scope in [hosted-muc](hosted-muc.md) changes in
  the same PR as the code (a Rocket.Chat decision, Q16; XEP-0045 §7.6).

**Usernames**

- **R20** A change of the username of a local user MUST be refused while they are a member
  of an XMPP room, of any role: a DM with an XMPP user, a hosted room or a mirrored
  channel. It is refused the way Rocket.Chat already refuses it for a member of a Matrix
  federated room: with the API error `error-not-allowed`, on every path that changes a
  username. The user's JID is their username (R38, [addressing R1](addressing.md)), so a
  rename would show their remote contacts and rooms a different person. A change of their
  name is not refused (R40). A user who has left every XMPP room can be renamed, as one who
  has left every Matrix room can (a Rocket.Chat decision, as Matrix federation does, Q8).

**Suspension**

- **R21** A domain is suspended from the moment the lists change so that they refuse it
  until they allow it again. A suspension affects every DM whose `xmppFederation.origin` is
  that domain, every mirrored channel whose `xmppFederation.origin` is that domain, and
  every hosted room with a member whose user record has that domain as
  `xmppFederation.origin`. When the allow list goes from empty to listing domains, every
  domain it does not list is suspended.
- **R22** When a suspension begins, each room it affects MUST get one system message that
  names the domain, such as "Federation with `navy.example` suspended", and when it ends,
  each room that got one MUST get one more, such as "Federation with `navy.example`
  restored". They are system messages of type `xmpp-federation-suspended` and
  `xmpp-federation-restored`, carry the domain, and are authored by `rocket.cat`, not by
  the administrator who changed the lists. The messages are not sent to any
  XMPP entity. A room gets one pair per suspension and per domain: a restart of the service
  while the suspension lasts posts nothing, and a change of the lists made while the
  service was stopped posts its messages when the service next starts (a Rocket.Chat
  decision).
- **R23** While a domain is suspended, nothing is sent to it and nothing is accepted from it
  (R14, R15): the sessions of local members in its rooms end with no leave sent, and its
  users are occupants of no hosted room. A message a local member saves in an affected room
  is stored and, for the suspended domain, MUST NOT be sent, then or after the suspension
  ends; remote occupants of a hosted room on other domains still receive it
  ([hosted-muc R14](hosted-muc.md)). The sender is shown no notice for that message: R22's
  message is the notice, where a link that is merely down reports each undelivered message
  ([connection-recovery](../intents/connection-recovery.md)).
- **R24** A suspension MUST NOT remove anyone from a room or a DM: the subscriptions of the
  suspended domain's users in hosted rooms and DMs, and of local members in its mirrored
  channels, stay as they are, and local members keep reading and posting. A member removed
  or banned in Rocket.Chat while their domain is suspended loses or keeps their
  subscription as [hosted-muc R9, R20](hosted-muc.md) say, with nothing sent (R15).
- **R25** When a suspension ends, every local member of each mirrored channel it affected,
  except those banned from it or unauthorized (R7), MUST be joined into the remote room
  again, as [remote-muc R4](remote-muc.md) rejoins on service start. Nothing else is
  rebuilt: the suspended domain's users join hosted rooms again on their own, as after a
  restart ([ADR 0012](../adr/0012-core-state-is-ephemeral-and-rebuilt-from-the-database.md)),
  and a DM resumes with the next message either side sends. The history a room replays on
  that join is stored as on any join ([remote-muc R10](remote-muc.md)), what was said there
  during the suspension included: a suspension cuts the connection, and what an allowed
  room relays is not checked (R34). Local members' own messages from that time stay unsent
  (R23) (a Rocket.Chat decision, Q10).
- **R26** The beginning and the end of a suspension MUST each be logged by the service
  with the domain and the id of every room and DM affected. The entry does not name who
  changed the lists: the service is not told, and Rocket.Chat already records every change
  of a setting, with the administrator who made it, as a `settings.changed` audit event (a
  Rocket.Chat decision, Q11).
- **R27** A file link sent before a suspension stops working when it begins, as
  [file-transfer R1](file-transfer.md) says.

**Failure and restart**

- **R28** When the permission of a user of this server cannot be read, that user MUST be
  treated as unauthorized for the operation at hand: R2 and R3 refuse with an API error and
  create nothing, the message of R4 is not sent, then or later, and its author is shown
  R41's notice, the user is not registered
  or joined under R6 and R7, and a stanza addressed to them is handled as R9 to R13 say. The
  failure is logged. A message whose addressee cannot be looked up at all is answered as
  R10 says, since the server cannot tell that it names a user who can chat. Nothing is
  admitted or sent because a check failed (a Rocket.Chat decision).
- **R32** When the allow and deny lists cannot be read, the lists read last MUST stay in
  force, and the read is tried again
  ([configuration-and-lifecycle R14](configuration-and-lifecycle.md)). A domain an
  administrator removed while the lists could not be read keeps federating until a read
  succeeds, and its suspension (R21, R22) begins then; a domain they added stays refused
  until then. This is the one place a failure leaves an authorization in force, and it is
  accepted so that a failed read does not cut off every authorized domain (a Rocket.Chat
  decision, Q13).
- **R29** Nothing this spec decides is kept in memory alone. After a restart of the service,
  a JID refused before is refused again, an unauthorized user is neither an occupant (R6)
  nor joined (R7), and a suspension that was in effect is still in effect, with no new
  system message (R22)
  ([ADR 0012](../adr/0012-core-state-is-ephemeral-and-rebuilt-from-the-database.md)).

## Design

Decided in the plan.

## Out of scope

- Allow lists of individual remote JIDs, lists of domains per user, and lists per room:
  deferred past S1 by the intent. Remote identities are authorized by domain alone.
- A setting for the deny list: the core has one, no setting exposes it
  ([configuration-and-lifecycle](configuration-and-lifecycle.md)). R14 to R17 and R21 hold
  for it once it has one.
- An administrator-assigned JID per user: the address is the one
  [addressing R1](addressing.md) derives.
- Hiding the content of an XMPP room from a member who is unauthorized. They keep their
  membership and read the room (R8); only what they send stays local (R4).
- Notices when federation stops for another reason: `XMPP_Server_Enabled` turned off, the
  license lost, the service stopped, a link that is down. None of these is a suspension, and
  R22 posts nothing for them.
- A banner or any other room element for a suspension: the intent settles on system
  messages.
- Telling the remote side about a suspension. Its servers see connections refused (R14) and
  nothing else; its users are told nothing.
- Delivering after a suspension what was posted during it: there is no queue (R23).
- An audit event for a suspension, as one durable record of the domain, the rooms and the
  administrator: the service log and the settings audit event hold it between them (R26).
- A username freed by a deletion and taken by another person gives that person the same
  JID.
- Decode-only mode: it forwards nothing to Rocket.Chat
  ([configuration-and-lifecycle R10](configuration-and-lifecycle.md)), so no address is
  looked up and R10 answers nothing there.
- A limit on the errors R10 sends: every message to an address that cannot chat produces
  one outbound stanza. Part of [scale-and-availability](../intents/scale-and-availability.md).
- Renaming remote users, and the role remote users hold: the permission is read for users
  of this server only.
- How Matrix federation uses its permission.
- Telling contacts of a changed name (XEP-0172 §4.3, which needs PEP), `<nick/>` in rooms
  and in invitations (XEP-0172 §6 discourages it), and vCards (XEP-0054, XEP-0292).

## Known defects

None; not implemented.

## Open questions

- **Q1** ~~Which permission is it? `access-federation` exists, is granted to `admin`, `user`
  and `federated-external`, and already gates Matrix room creation, invitations and joins;
  on the XMPP side it only hides the toggle in the client. Reusing it couples the two
  federations. A permission of its own keeps them apart and needs a default and a
  migration. Either way, is it read from the user's global roles only?~~ `access-federation`,
  read as Matrix federation reads it: R1.
- **Q2** ~~A `subscribe` or a `probe` addressed to an unauthorized user. The intent says
  presence addressed to them is ignored, but a username that does not exist is answered
  `unsubscribed`, and ignoring an unauthorized user alone tells a prober who they are.
  `unsubscribed` like a missing account, or every missing account ignored too?~~
  `unsubscribed`, like a missing account: R33.
- **Q3** ~~A `<message/>` without a body addressed to an unauthorized user or to a username
  that does not exist: an invitation (R13), a chat state, a receipt. Is it answered
  `service-unavailable`, or ignored as [chat-states R5](chat-states.md) says for a chat
  state to a missing username?~~ Answered, with no other effect: R31.
- **Q4** ~~An account on a refused domain that reaches us through an allowed one: an
  occupant of a remote room on an allowed MUC domain whose disclosed real JID is on a
  refused domain, or an inviter there named by that room. Is the message dropped or stored
  under a per-room record, and is the invitation dropped or does the room stand in?~~
  Neither: the lists govern direct connections only, and who else is in an allowed room is
  not checked: R34.
- **Q5** ~~May an unauthorized user create an XMPP room, or be added to one? Matrix refuses
  both on the server; for XMPP the client hides the toggle and the server checks
  nothing.~~ No, as Matrix: R35.
- **Q6** ~~Display names in DMs. Is the `<nick/>` of XEP-0172 §4.2 sent on the first message
  in the DM room, the first since a restart, or every message? Does a `<nick/>` on a remote
  user's `subscribe` or message rename their record, which [ADR
  0015](../adr/0015-remote-room-occupants-are-the-user-their-disclosed-jid-names.md)
  decides against?~~ On every message, and the latest name a remote user gave always wins:
  R36, R37.
- **Q7** ~~Display names in rooms. A local member's nick is their username, in hosted rooms
  and remote ones. Does "ours carry ours" mean the nick becomes the Rocket.Chat name?~~
  Yes: the name is the nickname and the username is the JID, everywhere: R38.
- **Q8** ~~When has a user "federated" for R20: being a member of an XMPP room now, or
  having ever been one or ever sent a stanza, which needs a mark stored on the user?~~
  Being a member of an XMPP room now, as the rename guard for Matrix rooms works: R20.
- **Q9** ~~Names: the API errors of R2 and R3 and of R16 and R17, the system message types
  of R22, and their author.~~ `error-not-authorized-federation`,
  `error-xmpp-domain-not-allowed`, `xmpp-federation-suspended` and
  `xmpp-federation-restored`, authored by `rocket.cat`: R2, R3, R16, R17, R22.
- **Q10** ~~History after a suspension. The rejoin of R25 brings in what was said in a
  remote room while its domain was suspended. Is that wanted, or is the rejoin made without
  history, or with history since the suspension ended?~~ It is stored as on any join: R25.
- **Q11** ~~Where R26 logs, and who "made the change": the service log, with the actor left
  to Rocket.Chat's own record of setting changes, or the audit log?~~ The service log,
  without the actor: R26.
- **Q12** ~~Does a user who loses the permission see anything, and do their XMPP DM partners
  receive an `unavailable` presence when it is lost?~~ An ephemeral notice on each message
  that is not sent, and one `unavailable` to each DM partner: R41, R42.
- **Q13** ~~The lists cannot be read. Today the server keeps running with the lists it last
  read and tries again, so a domain an administrator just removed keeps federating until a
  read succeeds. The intent says nothing fails open. Does a failed read stop the server
  until the lists can be read, or does the last list read stand?~~ The last list read
  stands: R32.
- **Q14** ~~Is a deactivated user one who cannot chat over XMPP? Today a message to them is
  stored in their DM like any other. Do R4 to R7 apply to them as to an unauthorized user,
  and does R9 answer every other stanza addressed to them as for a username that does not
  exist?~~ Yes to all three: R10, R30.
- **Q15** ~~Nick clashes under R38: two local members who share a name, a name a remote
  occupant already holds as nick, a remote room that answers `conflict`, and a name that
  cannot be a nick.~~ The member occupies the room under their username: R39.
- **Q16** ~~A name that changes while its user is in rooms: announced at once (XEP-0045
  §7.6), or kept until the service restarts or the member joins again?~~ At once, as Matrix
  federation does: R40.

## References

- RFC 6121 §4.3.2 (presence probes), §4.5 (unavailable presence), §8.5.1 (no such user)
- RFC 6120 §4.9.3.14 (`policy-violation`), §8.3.1 (error rules), §8.3.3.19
  (`service-unavailable`)
- XEP-0045 §7.2 (entering a room), §7.2.2 (presence broadcast), §7.2.6 (members-only rooms),
  §7.2.8 (nickname conflict), §7.6 (changing nickname), §7.14 (exiting a room)
- XEP-0172 §3 (format), §4.1 (presence subscription requests), §4.2 (message exchange), §5
  (implementation notes), §6 (former usages), §7 (security considerations)
- [ADR 0006](../adr/0006-remote-users-are-local-users-keyed-by-bare-jid.md),
  [ADR 0009](../adr/0009-one-remote-muc-session-per-local-member.md),
  [ADR 0012](../adr/0012-core-state-is-ephemeral-and-rebuilt-from-the-database.md),
  [ADR 0015](../adr/0015-remote-room-occupants-are-the-user-their-disclosed-jid-names.md),
  [ADR 0017](../adr/0017-reconfigure-restarts-the-listener-for-listener-settings-and-the-allow-list.md)
- [addressing](addressing.md), [direct-messages](direct-messages.md),
  [hosted-muc](hosted-muc.md), [remote-muc](remote-muc.md), [presence](presence.md),
  [s2s-connectivity](s2s-connectivity.md),
  [configuration-and-lifecycle](configuration-and-lifecycle.md),
  [file-transfer](file-transfer.md), [chat-states](chat-states.md)
- [connection-recovery](../intents/connection-recovery.md)
