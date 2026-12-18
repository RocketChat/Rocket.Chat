---
status: draft
standards: [RFC 6120, RFC 6121, RFC 6122, XEP-0045, XEP-0172]
adrs: [0006, 0009, 0012, 0015, 0017]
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

- **R2** An unauthorized user who opens a DM by typing a bare JID, when they have no DM
  with that JID yet, MUST be refused with the API
  error `error-not-authorized-federation` (R35), whether or not the JID already has a user
  record. No user record and no room
  is created, and a DM they already hold opens as before (R8) ([direct-messages R7](direct-messages.md);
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
- **R41** Each time an unauthorized user saves or edits a message in an XMPP room, they MUST
  be shown a notice that it was not sent because they are not allowed to federate, whoever
  is in the room: also when nothing would have gone out for any member, as in a hosted
  room with no remote occupant, since who occupies a room changes by the minute. The notice is
  ephemeral: only the author sees it, it is not stored, and it is gone on reload. No system
  message is posted in the room (a Rocket.Chat decision, Q12, Q22).
- **R44** An edit of a message that was never sent MUST NOT be sent as a correction,
  whenever it is made: a message R4 kept back, edited once its author holds the permission
  again, and a message saved in a DM or a mirrored channel while its domain was suspended
  (R23), edited once the suspension has ended. The peer holds no message to correct. No
  notice is shown for such an edit when its author may federate, which is accepted. An
  edit by an unauthorized user is not sent either, whether or not the message was sent
  before they lost the permission, and R41 shows them its notice each time. In a hosted
  room a message saved during a suspension went to the occupants on other domains, so its
  edits are sent as [hosted-muc R14](hosted-muc.md) says (a Rocket.Chat decision, Q18;
  [message-corrections](message-corrections.md)).
- **R5** A stanza MUST NOT be sent on behalf of an unauthorized user, other than the
  `unavailable` presences of R7 and R42 and the answers R9 gives: no presence to
  their DM partners ([presence R1](presence.md)), no answer to a subscription request
  (R33), no chat state, receipt, retraction or file link. What they
  say in Rocket.Chat stays in Rocket.Chat; what they do to a hosted room is R43.
- **R43** What an unauthorized user does to a hosted room in Rocket.Chat MUST be sent to
  its remote occupants as when any other member does it, since these stanzas speak for the
  room and not for the user: removing or banning a remote member
  ([hosted-muc R9, R20](hosted-muc.md)), changing the topic
  ([hosted-muc R19](hosted-muc.md)), deleting the room ([hosted-muc R21](hosted-muc.md)),
  and adding a local member who holds the permission, who is published as
  [hosted-muc R16](hosted-muc.md) says. Kept back, a removal would leave the remote member
  an occupant of a room they no longer belong to (a Rocket.Chat decision, Q17).
- **R6** An unauthorized user MUST NOT be an occupant of a hosted room. They are left out
  when the room is registered ([hosted-muc R2](hosted-muc.md)) and are not published when
  they are added to it or join it ([hosted-muc R16](hosted-muc.md)). When a member who is an
  occupant loses the permission, the remote occupants MUST receive their `unavailable`
  presence as [hosted-muc R10](hosted-muc.md) sends it for a member who leaves; when they
  hold it again they MUST be published as hosted-muc R16 publishes a new member, unless
  they are banned from the room (hosted-muc R2)
  (XEP-0045 §7.14, §7.2.2).
- **R7** An unauthorized user MUST have no session in a remote room. They are not joined
  when they are added to a mirrored channel, on service start, or by saving a message in it
  ([remote-muc R3, R4, R8](remote-muc.md)). When a member with a session loses the
  permission, the session MUST leave the room with an `unavailable` presence
  (XEP-0045 §7.14). When they hold it again, they MUST be joined into the room of every
  mirrored channel they are a member of and not banned from, as
  [remote-muc R3](remote-muc.md) joins a member added later; a join that fails is handled as [remote-muc R5](remote-muc.md) says.
- **R42** When a local user loses the permission while presence is enabled
  ([presence R5](presence.md)), an `unavailable` presence MUST be sent from their bare JID
  to the `with` JID of every XMPP DM room they are in, so no partner keeps showing them
  online. After it and the leaves of R7, nothing is sent on their behalf (R5). When they hold the permission again,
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
  ([presence R2](presence.md); RFC 6121 §8.5.1). One of type `subscribed`, `unsubscribe`
  or `unsubscribed` has no effect either, as [presence R4](presence.md) says for any
  addressee.
- **R33** A `<presence type='subscribe'/>` addressed to an unauthorized user MUST be
  silently ignored, even when the sender shares a DM with them: no `subscribed`, no
  `unsubscribed` and no `subscribe` of our own is sent. One addressed to a username that
  does not exist MUST be ignored the same way, where the server answers `unsubscribed`
  today; [presence R3](presence.md) changes in the same PR as the code, and still answers
  `unsubscribed` for a user who can chat and shares no DM with the sender. A `probe` addressed to them MUST be
  handled as one to a username that does not exist: not answered today
  ([presence R4](presence.md)), and answered `unsubscribed` once
  [chat-states R15](chat-states.md) is in force. With presence off, neither is answered
  ([presence R5](presence.md)). An
  answer that differs from a missing account's would tell a prober who is unauthorized.
  Ignoring the `subscribe` is the MUST of RFC 6121 §8.5.1 for an account that does not
  exist; for a `probe`, §8.5.1 allows either answer (Q2; RFC 6121 §4.3.2, §8.5.1).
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
  An unauthorized user is refused as R2 and R3 say instead, with
  `error-not-authorized-federation`, here and in R17: the permission is checked first, so
  the error is the one that holds whatever JID they type, and it tells them nothing of
  the lists (a Rocket.Chat decision, Q21).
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
  A message without a body carries none. Sending it on every message goes beyond
  XEP-0172 §4.2, which asks for it on the first message to a contact and says nothing of
  later ones: the server
  keeps no record of what a partner already knows. direct-messages R5 changes in the same
  PR as the code (a Rocket.Chat decision, Q6; XEP-0172 §3, §4.2).
- **R37** A `<nick/>` that is not empty, on a `chat` or `normal` message from a remote user
  that is stored ([direct-messages R1](direct-messages.md)) or on a `subscribe` from a
  remote user who has a user record, received while presence is enabled
  ([presence R5](presence.md)), MUST become that user's display name. The latest name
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
  - it is longer than 1023 bytes, holds nothing but whitespace, or is not a valid
    resourcepart (RFC 6122 §2.4);
  - in a hosted room, another occupant, local or remote, already holds it as nick when the
    member would be published. Of local members who share a name when the room is
    registered ([hosted-muc R2](hosted-muc.md)), the one who has been a member longest
    keeps it;
  - a remote room refuses their join with `conflict`, or with any other error that names
    the nick, such as `jid-malformed` or the `not-acceptable` of a room whose nicks are
    locked down: the join is sent once more under the username, and a refusal of that one
    is a failed join ([remote-muc R5](remote-muc.md)).

  A remote room that admits the member under a nick it chose itself (status code 210) is
  obeyed: the member occupies it under that nick, and it is the nick
  [remote-muc R9](remote-muc.md) skips as the session's own.

  A username outranks a name, since only one user holds it. When a local member must
  occupy a room under their username and another local member holds it there as their
  name, the holder MUST move to their own username first, announced as R40 announces a
  changed nick, and the member takes it.

  A member never takes their name from a remote occupant who holds it. Their username is
  another matter: a remote occupant who holds it as nick is removed and the member takes
  it, as [hosted-muc R23](hosted-muc.md) says. The entry "Nick conflicts" under Out of
  scope in [remote-muc](remote-muc.md) changes in the same PR as the code (a Rocket.Chat
  decision, Q15, Q19; XEP-0045 §7.2.2, §7.2.8, §7.6, §17.1).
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
- **R45** When a suspension begins, every remote user whose record has the suspended domain
  as `xmppFederation.origin` and is not offline MUST be set offline, stored and broadcast
  as [presence R2](presence.md) does for an `unavailable` presence, whether or not presence
  is enabled: their own `unavailable` can no longer arrive (R14). It happens when R22's
  messages are posted, so at the next start for a change made while the service was
  stopped. When the suspension ends nothing is restored: the user's next presence sets
  their status (a Rocket.Chat decision, Q20).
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
  treated as unauthorized for the operation at hand: R2, R3 and R35 refuse with an API error and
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
- A nick change a remote occupant of a hosted room asks for (XEP-0045 §7.6): R40 changes
  the nicks of local members only, and [hosted-muc](hosted-muc.md) keeps the rest out of
  scope.
- Telling DM partners of a permission lost or regained while the service was stopped
  (R42): no presence is sent when the service stops or starts, which
  [presence](presence.md) Q1 and Q2 leave open.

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
  Every missing account ignored too, as RFC 6121 §8.5.1 requires for a `subscribe`: R33.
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
- **Q17** ~~What an unauthorized user does to a hosted room, not as an occupant: removing or
  banning a remote member, changing the topic, deleting the room, adding a local member
  who holds the permission. Sent, or kept in Rocket.Chat as R5 says?~~ All sent, since they
  are the room's stanzas and not the user's: R43.
- **Q18** ~~An edit of a message that was never sent (R4, R23), made once the author holds
  the permission again or the suspension has ended: is the correction sent? And is R41's
  notice shown when an unauthorized user edits a message that was sent before they lost
  the permission?~~ Never sent, and the notice is shown for every edit an unauthorized
  user makes: R44.
- **Q19** ~~A name that cannot be a nick for a reason R39 does not list: one that is not a
  valid resourcepart, one a remote room refuses with an error other than `conflict`, one a
  remote room rewrites (status 210), and a member whose username another local member
  holds as their name.~~ The username in the first two, the room's nick in the third, and
  the holder of the name moves to their own username in the fourth: R39.
- **Q20** ~~The status Rocket.Chat shows for the users of a suspended domain: one who was
  online when the suspension began stays online to local users until it ends.~~ Each is
  set offline when the suspension begins, and their next presence after it ends sets it
  again: R45.
- **Q21** ~~An unauthorized user who types a JID on a refused domain: R2 and R16 both apply
  and name different errors.~~ `error-not-authorized-federation`: R16.
- **Q22** ~~Is R41's notice shown when nothing would have been sent anyway, as for a message
  saved in a hosted room with no remote occupant?~~ Yes, for every message an unauthorized
  user saves in an XMPP room: R41.

## References

- RFC 6121 §4.3.2 (presence probes), §4.5 (unavailable presence), §8.5.1 (no such user)
- RFC 6122 §2.4 (resourcepart)
- RFC 6120 §4.9.3.14 (`policy-violation`), §8.3.1 (error rules), §8.3.3.19
  (`service-unavailable`)
- XEP-0045 §7.2 (entering a room), §7.2.2 (presence broadcast), §7.2.6 (members-only rooms),
  §7.2.8 (nickname conflict), §7.6 (changing nickname), §7.14 (exiting a room), §17.1
  (room nicknames)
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
