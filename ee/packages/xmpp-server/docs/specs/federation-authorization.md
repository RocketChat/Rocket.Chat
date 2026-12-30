---
status: planned
standards: [RFC 6120, RFC 6121, XEP-0045]
adrs: [0006, 0009, 0012, 0015, 0017, 0018]
code: []
tests: []
---

# Spec: Federation authorization

## Summary

An administrator decides which people may talk across the federation boundary, not only
which servers. A Rocket.Chat user federates only while one of their roles grants the
federation permission; without it they cannot reach an XMPP user, and to XMPP users their
address looks like one nobody holds. An XMPP user federates only while their domain passes
the allow and deny lists. Taking a domain off the lists suspends every conversation with
that domain, and with no other: a server's rooms usually live on a domain of their own,
which is suspended only when it too is taken off. In a suspended conversation
nothing is sent or accepted, the rooms and DMs stay, their history shows when the suspension
began and ended, if the server was running when it did, and local members keep talking.

## Motivation

[Intent: per-identity federation authorization](../intents/federation-authorization.md).
Today only the domain is checked, so any local user can message any JID on an allowed domain
and the other way round. Defense and coalition deployments need to name the people.

The intent stays as it was accepted. Where the two differ, this spec holds:

- an edit made after a suspension delivers a message posted during it (R44);
- the lists read last stay in force when the lists cannot be read (R32);
- a user who has left every XMPP room can be renamed, though they have federated (R20);
- the log of a suspension does not name who changed the lists, which the
  `settings.changed` audit event does (R26);
- a user losing or regaining the permission posts no system message in their rooms and is
  not logged (a Rocket.Chat decision): the user is shown a notice when they save or edit a
  message while without it (R41);
- the permission is checked before the lists when a user types or adds a JID (R16);
- an account on a refused domain, met through a room on an allowed one, can leave a user
  record, stored messages, and a room and subscription when it invites a user (R34);
- the history a remote room replays after a suspension is stored, what was said there
  during it included (R25);
- what an unauthorized user does to a hosted room, such as removing a member or deleting
  the room, is still sent to its remote occupants (R43);
- a ping and a presence probe addressed to an unauthorized user are answered as for a
  username nobody holds, not with `service-unavailable` or silence (R11, R33);
- a DM partner whose server probed a user while they were unauthorized no longer
  subscribes to them, and has to ask again once they hold the permission (R33);
- a suspension that begins or ends while the server is not running leaves no system
  message, no offline status and no log entry, then or later (R21, R22);
- a room whose suspension message could not be stored, or a user whose status could not
  be set, is left without it, the log entry being the record (R46);
- a file link sent before its author lost the permission keeps working until it expires,
  and a stanza of theirs still waiting for its connection is sent (Out of scope, R5);
- display names are carried in neither direction until a spec of their own is agreed
  (Out of scope).

## Behaviour

In this spec, **the permission** is `access-federation`, the one Matrix federation reads (R1). **An unauthorized
user** is a user of this server who does not hold it. **A refused domain** is one the allow
and deny lists refuse ([addressing R5](addressing.md)). **An XMPP room** is a room stamped
`xmppFederation`, of any role.

Where another spec has the server act for a local user or a local member, by sending
their message, correction, presence or typing, by making them an occupant or joining them
into a room, or by answering a stanza addressed to them, it means one who may federate;
this spec says what happens in its place for an unauthorized user. The requirements cited
below, such as [hosted-muc R2, R14, R16](hosted-muc.md),
[remote-muc R3, R4, R8](remote-muc.md), [presence R1, R3, R8](presence.md),
[direct-messages R5](direct-messages.md) and
[message-corrections R1](message-corrections.md), are examples of it and not the whole:
a requirement any spec gains later is narrowed the same way. In the same PR as the code,
each spec this narrows, such as hosted-muc, remote-muc, presence, direct-messages,
message-corrections and chat-states, gains one sentence at the head of its Behaviour
that says so and points here. A requirement whose behaviour changes for every user is
named where it changes, such as in R5, R6, R10, R12, R14, R28 and R31.

What this spec refuses or tells a user in an XMPP room, the rename of R20, the joining and
adding of R35, the notice of R41 and the topic of R43, depends on the room's stamp and the
user's permission, not on whether XMPP is running: it holds while XMPP is turned off, the license is missing or the service is
stopped, so that turning XMPP off and on is no way round it (a Rocket.Chat decision).

**The permission**

- **R1** A user of this server holds the permission while one of their roles grants
  `access-federation`, the permission that gates Matrix federation, read as Matrix
  federation reads it: from the roles the user holds across the workspace, so a role held
  in one room grants nothing. A role that may federate over Matrix may federate over XMPP,
  and no permission tells the two apart. Holding it is the role grant and nothing else: the
  verified email domain Matrix federation also asks for when
  `Federation_Service_Validate_User_Domain` is on is not checked, and a remote user of
  Matrix federation, who is not a user of this server, is never an unauthorized user (a
  Rocket.Chat decision, Q25). The grant counts for a bot, the user of an app and a guest
  as for anyone. An account that federated before this spec and does not hold the
  permission stops when it takes effect; [operations.md](../operations.md) and the
  changeset say so in the same PR as the code (a Rocket.Chat decision).
  It MUST be read each time the user would federate: on every
  operation of R2 to R7, R35 and R43 and for every stanza addressed to them that reaches no session
  of theirs (R9, R28). Granting or removing
  it, on a role or by giving or taking a role, a role synced from LDAP or SAML included,
  takes effect without a restart of the service (a Rocket.Chat decision, Q1). What R6, R7
  and R42 do when it is lost or held again MUST happen at once, on the change and not on
  the user's next operation: the
  [intent](../intents/federation-authorization.md) has a revoked authorization stop
  federated traffic at once. A change made while the server is not running has nothing
  to act on, and nothing is made up for it later: from the next start the user is or is
  not an occupant and joined as R6 and R7 say for a start (R29), and no presence is sent
  for the change (Out of scope).
- **R30** A deactivated user of this server MUST be treated as an unauthorized user in
  every requirement of this spec, whatever their roles grant. Deactivating a user acts as
  losing the permission does in R6, R7, R8 and R42: they stop being an occupant of hosted
  rooms, their sessions leave remote rooms, their DM partners receive their `unavailable`,
  and their subscriptions stay, except in a private room Rocket.Chat deletes because no
  other active member is left to own it. Reactivating a user who
  holds the permission acts as holding it again does (a Rocket.Chat decision, Q14).
  Deleting a user of this server MUST act as losing the permission does in R6, R7 and R42:
  they stop being an occupant of hosted rooms, their sessions leave remote rooms, and the
  partners of the DMs they had receive their `unavailable`, though Rocket.Chat deletes
  those DMs with the user. R8 does not apply, since their subscriptions are deleted too.
  From then on their address is one of a username that does not exist (a Rocket.Chat
  decision).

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
  permission, and no room and no subscription is created. A call that names several
  users, one of them unauthorized, MUST be refused whole: a room that lists them when it
  is created is not created, as R17 says for a refused JID, and a call that adds several
  users adds none of them. A call that names no one and takes every user of the workspace
  or every member of another room, such as `channels.addAll`, `groups.addAll` and the
  `/invite-all-to` and `/invite-all-from` commands, MUST instead skip each unauthorized
  user, creating no subscription for them, log it, and add the others; the commands also
  tell the person who ran them who was skipped. This holds on every path that adds a user
  to a room. A path with no caller to refuse, such as a default channel joined
  on sign-up, a channel synced from LDAP or from a team, or an import, MUST skip the user
  for that room, creating no subscription, and log it. Memberships they already hold
  stay (R8), which is what R4, R6 and R7 are about (a Rocket.Chat decision, Q5, Q23,
  Q34).
- **R4** A message an unauthorized user saves in an XMPP room, whatever the room's role, is
  stored in Rocket.Chat and MUST NOT be sent to any XMPP entity, and neither is an edit
  they make of it while unauthorized. It is not sent once the user holds the permission
  again either, unless they edit it then (R44)
  ([direct-messages R5](direct-messages.md), [hosted-muc R14](hosted-muc.md),
  [remote-muc R8](remote-muc.md); as [addressing R13](addressing.md) treats a user with no
  JID).
- **R41** Each time an unauthorized user saves or edits a message in an XMPP room, they MUST
  be shown a notice that it was not sent because they are not allowed to federate, whoever
  is in the room: also when nothing would have gone out for any member, as in a hosted
  room with no remote occupant, since who occupies a room changes by the minute. A system
  message is not such a message, since [direct-messages R5](direct-messages.md) sends none
  for anyone: the one a topic change leaves (R43) and R22's own bring no notice. Neither is an edit of
  another user's message, which [message-corrections R2](message-corrections.md) keeps
  local whoever makes it: the notice is for what the permission alone kept back. The notice is
  ephemeral: only the author sees it, it is not stored, and it is gone on reload. No system
  message is posted in the room (a Rocket.Chat decision, Q12, Q22).
- **R44** An edit made by an author who may federate MUST be sent as a correction, as
  [message-corrections R1](message-corrections.md) says, also when the message it edits
  was never sent: a message R4 kept back, edited once its author holds the permission
  again, and a message saved while its domain was suspended (R23), edited once the
  suspension has ended. No record is kept of which messages were sent. An edit made while
  the domain is still suspended is not sent to it (R15), then or later, there being no
  queue; a hosted room's occupants on other domains receive it
  ([hosted-muc R14](hosted-muc.md)). The peer holds no
  message with the id the correction replaces, and what it does then is its own: a
  receiver that finds no message to replace typically shows the correction as a new
  message, dated when the edit was made and carrying the edited text, as this server does
  for one it receives ([message-corrections](message-corrections.md) Q1). So an edit
  delivers a message that was kept back, which is accepted: its author may federate when
  they make it, and could post the same text again. An edit an unauthorized user makes of their own message is
  not sent, whether or not the message was sent before they lost the permission (R5), and
  R41 shows them its notice each time (a Rocket.Chat decision, Q18).
- **R5** A stanza of any kind MUST NOT be sent on behalf of an unauthorized user, such as
  a presence to their DM partners on a change of status ([presence R1](presence.md)), an
  answer to a
  subscription request (R33), a chat state, a receipt, a retraction or a file link. The
  only exceptions are the `unavailable` presences of R6, R7 and R42, the answers R9
  gives, and the presence sent when presence is turned back on:
  [presence R9](presence.md) sends a presence for every local user to their DM partners
  then, that being a change of the system and not something a user does, and for an
  unauthorized user it MUST be `unavailable` from their bare JID, whatever their status,
  so that no partner keeps showing them online, as R42 has it; presence R9 changes in
  the same PR as the code (a Rocket.Chat decision, Q40). What they
  say in Rocket.Chat stays in Rocket.Chat; what they do to a hosted room is R43. A stanza
  handed over for sending while they held the permission, and still waiting for its
  connection when they lose it ([s2s-connectivity R10](s2s-connectivity.md)), is sent
  when the connection comes up: the permission is read when the user acts (R1), as R14
  handles a stanza dispatched before a change (a Rocket.Chat decision). When a user loses
  the permission, the last chat state sent for them and the wait that follows a
  `<composing/>` ([chat-states R17, R18](chat-states.md)) are discarded as a restart
  discards them, with no `<paused/>` sent, so that their next typing once they hold it
  again is sent; chat-states R17 and R18 gain the event in the same PR as the code (a
  Rocket.Chat decision).
- **R43** What an unauthorized user does to a hosted room in Rocket.Chat MUST be sent to
  its remote occupants as when any other member does it, since these stanzas speak for the
  room and not for the user, such as removing or banning a remote member
  ([hosted-muc R9, R20](hosted-muc.md)), deleting the room ([hosted-muc R21](hosted-muc.md)),
  and adding a local member who holds the permission, who is published as
  [hosted-muc R16](hosted-muc.md) says. Kept back, a removal would leave the remote member
  an occupant of a room they no longer belong to. The topic is the exception, being text
  the user wrote, which every remote occupant and every later newcomer would receive
  ([hosted-muc R2, R19](hosted-muc.md)): an unauthorized user who changes the topic of a
  hosted room MUST be refused with the API error `error-not-authorized-federation`, and
  the topic stays as it was, for local members too. The topic of a mirrored channel is
  never sent to its room, and they can change it (a Rocket.Chat decision, Q17).
- **R6** An unauthorized user MUST NOT be an occupant of a hosted room. They are left out
  when the room is registered on service start
  ([hosted-muc R2](hosted-muc.md)), and they cannot be added
  to it or join it (R35). Registering the room again because its settings changed
  (hosted-muc R2) reads no permission and changes nobody's occupancy: of what this spec adds, only a
  change of permission (R1, R30) and a saved or edited message do (Q39). When a member who is an
  occupant loses the permission, the remote occupants MUST receive their `unavailable`
  presence as [hosted-muc R10](hosted-muc.md) sends it for a member who leaves; when they
  hold it again they MUST be published as hosted-muc R16 publishes a new member, unless
  they are banned from the room (hosted-muc R2). A member who holds the permission, has a JID
  ([addressing R13](addressing.md)), is
  not banned and is not an occupant, as after R28 treated them as unauthorized, MUST be
  published the same way when they save or edit a message in the room, before that
  message or correction is sent, as [remote-muc R8](remote-muc.md) joins a member who has no session
  (XEP-0045 §7.14, §7.2.2). Their typing does not publish them, and while they are not an
  occupant it MUST NOT be sent to the room's remote occupants, as remote-muc R8 sends
  none for a member without a session; [chat-states R7](chat-states.md), which sends the
  typing of every local member, changes in the same PR as the code (a Rocket.Chat
  decision, Q36). A member who is not an occupant, being unauthorized or left out by
  R28, leaves the room or is removed from it with no presence sent to its remote
  occupants; [hosted-muc R10](hosted-muc.md), which broadcasts one for every local
  member, changes in the same PR as the code (a Rocket.Chat decision).
- **R7** An unauthorized user MUST have no session in a remote room
  ([ADR 0009](../adr/0009-one-remote-muc-session-per-local-member.md)). They are not joined
  on service start or by saving a message in a mirrored channel
  ([remote-muc R4, R8](remote-muc.md)), and they cannot be added to one (R35). When a member with a session loses the
  permission, the session MUST leave the room with an `unavailable` presence
  (XEP-0045 §7.14). When they hold it again, they MUST be joined into the room of every
  mirrored channel they are a member of and not banned from, as
  [remote-muc R3](remote-muc.md) joins a member added later; a join that fails is handled as [remote-muc R5](remote-muc.md) says.
- **R42** When a local user loses the permission while presence is enabled
  ([presence R5](presence.md)), an `unavailable` presence MUST be sent from their bare JID
  to the `with` JID of every XMPP DM room they are in, so no partner keeps showing them
  online. After it and the `unavailable` presences of R6 and R7, nothing is sent on their
  behalf but what R5 excepts. When they hold the permission again,
  their current presence MUST be sent to the same partners, as [presence R1](presence.md)
  sends a change of status. Neither is sent to a partner on a refused domain (R15) (a
  Rocket.Chat decision, Q12; RFC 6121 §4.5).
- **R8** Losing the permission MUST NOT remove the user from any XMPP room or DM: their
  subscriptions stay as they are. As a member they keep reading what Rocket.Chat stores in
  those rooms, including what remote users post in a hosted room and what other members'
  sessions bring in from a remote room (a Rocket.Chat decision).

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
  answer one to a username that does not exist, whoever asks, their DM partner included
  (RFC 6121 §8.5.1). An IQ `result` or `error` addressed to them MUST be handled as one
  addressed to a username that does not exist (R9). A ping is still answered with a
  result, as [ping R1](ping.md) answers it for any JID at the domain, a username nobody
  holds included, so the answer does not tell an unauthorized user apart (a Rocket.Chat
  decision, as ping R1).
- **R12** A `<presence/>` without a type or of type `unavailable`, addressed to an
  unauthorized user, MUST be ignored: it is not answered and changes no remote user's status
  ([presence R2](presence.md); RFC 6121 §8.5.1). One addressed to a username that does not
  exist MUST be ignored the same way, where it sets its sender's status today; presence R2,
  which names no addressee, changes in the same PR as the code (RFC 6121 §8.5.1). One of
  type `subscribed`, `unsubscribe`
  or `unsubscribed` has no effect either, as [presence R4](presence.md) says for any
  addressee. One of type `error` MUST be handled as one addressed to a username that does
  not exist (R9).
- **R33** A `<presence type='subscribe'/>` addressed to an unauthorized user MUST be
  silently ignored, even when the sender shares a DM with them, whose request
  [ADR 0018](../adr/0018-presence-probes-are-answered-for-dm-partners.md) otherwise
  accepts: no `subscribed`, no `unsubscribed`, no presence and no `subscribe` of our own
  is sent, as [presence R3](presence.md) ignores one addressed to a username that does not
  exist. A `probe` addressed to them MUST be answered as [presence R8](presence.md)
  answers one to a username that does not exist, their DM partner included: with
  `unsubscribed` from the bare JID of the address it was sent to, and with nothing else.
  With presence off, neither is answered ([presence R5](presence.md)), and a probe is
  left unanswered when a read its answer needs fails (R28). An
  answer that differs from a missing account's would tell a prober who is unauthorized.
  Ignoring the `subscribe` is the MUST of RFC 6121 §8.5.1 for an account that does not
  exist; for a `probe`, §8.5.1 allows either answer, and `unsubscribed` is the one
  Openfire and Prosody give, where ejabberd gives none (Q2; RFC 6121 §4.3.2, §8.5.1).
- **R13** A MUC invitation addressed to an unauthorized user, mediated or direct, MUST
  create no user record for the inviter and no mirrored channel, add the invitee to no room
  and start no join ([remote-muc R1, R2](remote-muc.md)). It is answered as R31 says.

**Refused domains**

- **R14** What a refused domain itself sends MUST NOT leave a user record, a room, a
  subscription or a stored message. Its connection is refused before any stanza of it is dispatched: by the
  stream error `policy-violation`, a failed SASL exchange or a failed dialback exchange
  ([s2s-connectivity R2, R4, R5, R6](s2s-connectivity.md); RFC 6120 §4.9.3.14). A domain
  that authenticated before the lists changed so that they refuse it MUST lose its
  connections when they change, inbound and outbound, each closed with the stream error
  `policy-violation`, and what was queued for it is not sent (R15). A stanza of that
  domain dispatched before the change is handled as if the change came after it. The
  connections of every other domain stay open: a change of the lists is applied to the
  running server and does not restart the listener. A connection on which a refused
  domain and an allowed one have both authenticated
  ([s2s-connectivity R6](s2s-connectivity.md)) is closed with the rest, a stream error
  being for the whole stream, and the allowed domain connects again (Q37).
  [configuration-and-lifecycle R6](configuration-and-lifecycle.md), which restarts it for
  a change of the allow list, and [operations.md](../operations.md#when-a-change-takes-effect) change
  in the same PR as the code, which also adds an ADR that supersedes
  [ADR 0017](../adr/0017-reconfigure-restarts-the-listener-for-listener-settings-and-the-allow-list.md),
  keeping its decision but for the allow list (a Rocket.Chat decision, Q27).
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
- **R34** The lists are applied to a domain, never to an account that reaches us through
  another domain. An account on a refused domain that reaches us through an
  allowed one MUST be handled as any other account: a message it posts in a remote room on
  an allowed domain is stored under the record [remote-muc R6](remote-muc.md) gives its
  author, the record of its real JID when the room discloses it
  ([ADR 0015](../adr/0015-remote-room-occupants-are-the-user-their-disclosed-jid-names.md)),
  and an invitation from
  that room naming it as inviter is handled as [remote-muc R1](remote-muc.md) says. The
  user record this creates changes nothing in R15 to R17: nothing is sent to that account's
  domain, and no DM with it can be opened (a Rocket.Chat decision, Q4).

**Hosted public channels**

- **R18** A hosted public channel MUST admit a join from any JID on a domain the lists
  allow, as [hosted-muc R4](hosted-muc.md) says; no room carries a list of its own, and
  remote JIDs hold no permission to check. A room that needs its own member list is a
  private group, entered by invitation ([hosted-muc R4, R11](hosted-muc.md);
  XEP-0045 §7.2.6).

**Usernames**

- **R20** A change of the username of a local user MUST be refused while they are a member
  of an XMPP room, of any role: a DM with an XMPP user, a hosted room or a mirrored
  channel. It is refused the way Rocket.Chat already refuses it for a member of a Matrix
  federated room: with the API error `error-not-allowed`, on every path that changes a
  username. The user's JID is their username
  ([addressing R1](addressing.md)), so a rename would show their remote contacts and rooms a
  different person. A login, a directory sync or an import that would rename the user is
  refused the same way, but the refusal MUST NOT stop the rest of it: the username stays as
  it is, the refusal is logged with the user's id, and everything else the operation does,
  such as a change of their name, a deactivation, a sync of their roles or the login itself,
  MUST complete, with the result it would have had if the rename had gone through. A member
  of a Matrix federated room is handled as before, this being about XMPP rooms only. A
  change of their name is not refused. A user who is no longer a member of any XMPP room can
  be renamed. A DM with an XMPP user cannot be left, so it counts until it is deleted, which
  by default only an administrator can do (a Rocket.Chat decision, Q8).

**Suspension**

- **R21** A domain MUST be held suspended from the moment the lists change so that they
  refuse it until they allow it again (a Rocket.Chat decision). A suspension affects every DM whose `xmppFederation.origin` is
  that domain, every mirrored channel whose `xmppFederation.origin` is that domain, and
  every hosted room with a member whose user record has that domain as
  `xmppFederation.origin`. When the allow list goes from empty to listing domains, every
  domain it does not list is suspended. A suspension is of the domain the lists refuse
  and of no other ([addressing R5](addressing.md)): a subdomain they still allow keeps
  federating. Taking `navy.example` off and leaving `conference.navy.example`, where its
  rooms are, suspends the DMs with its users and ends their occupancy of hosted rooms (R23), while
  the channels that mirror its rooms carry on in both directions, what its users say
  there included (R34). The description of the `XMPP_Server_Domain_Allow_List` setting
  MUST tell the administrator that each entry names one domain and none under it, and
  that cutting off a server takes removing the domain of its rooms as well;
  [operations.md](../operations.md#domain-allow-list) says the same, and both change in
  the same PR as the code (a Rocket.Chat decision). What a suspension does when it begins
  and when it ends (R22, R23, R25, R26, R45) is done only for a change of the lists that
  the running server applies. For one made while it is not running, whether the service
  is stopped, XMPP is turned off or the license is missing, nothing is done, then or at
  the next start, the first start with this capability included: the lists are enforced
  from that start (R14, R15, R29), and no system message is posted, no status is set and
  nothing is logged for it, since the server does not know what the lists were before it
  started. A change of the lists applied together with a setting that restarts the
  listener ([configuration-and-lifecycle R6](configuration-and-lifecycle.md)), as when
  one save changes both, is not such a start: the service is running and knows the lists
  it had, so the suspension begins or ends as for any change the running server applies.
  What R14 and R23 put on the wire may then be the restart's own: every connection is
  closed as a restart closes it and every remote occupant is dropped with no presence
  sent, with no `policy-violation` and no status code 333 first. The system messages,
  the statuses, the log entry and the rejoin are done all the same (R22, R25, R26, R45)
  (a Rocket.Chat decision, Q38).
- **R22** When a suspension begins, each room it affects MUST get one system message that
  names the domain, such as "Federation with `navy.example` suspended", and when it ends,
  each room that got one MUST get one more, such as "Federation with `navy.example`
  restored". They are system messages of type `xmpp-federation-suspended` and
  `xmpp-federation-restored`, carry the domain, and are authored by `rocket.cat`, not by
  the administrator who changed the lists. The messages are not sent to any
  XMPP entity. A room gets one pair per suspension and per domain. A start of the service
  posts nothing, whether the suspension began before it stopped or the lists changed
  while it was not running (R21). A room whose suspension began or ended then is left
  without the message for it: one that got the first and not the second keeps showing
  the suspension though traffic has resumed, and one that got neither shows no gap (a
  Rocket.Chat decision).
- **R23** While a domain is suspended, nothing is sent to it and nothing is accepted from it
  (R14, R15). When the suspension begins, the sessions of local members in its rooms end
  with no leave sent, and its users stop being occupants of hosted rooms: nothing is sent
  to them, and the remaining remote occupants MUST receive their `unavailable` presence
  with status code 333 and no 307, as [hosted-muc R22](hosted-muc.md) removes an occupant
  whose server cannot be connected to. Nothing else is touched: remote occupants on other
  domains stay occupants, and the sessions of local members in mirrored channels on other
  domains stay joined (R14) (a Rocket.Chat decision, Q27). The last chat state sent to a DM
  partner on the domain or to a room on it, and its wait, are discarded then as a restart
  discards them, and every typing indicator shown for a user of the domain is cleared at
  once, as [chat-states R19](chat-states.md) clears them when the server stops;
  chat-states R17 to R19 gain the event in the same PR as the code (a Rocket.Chat
  decision). A
  message a local member saves in an affected room
  is stored and, for the suspended domain, MUST NOT be sent, then or after the suspension
  ends, unless it is edited after it ends (R44); remote occupants of a hosted room on other domains still receive it
  ([hosted-muc R14](hosted-muc.md)). Each time
  a local member saves or edits a message in an affected room (R21), they MUST be shown a
  notice that it was not sent to the domain because federation with it is suspended,
  naming every suspended domain the room has. It is shown whether or not the room got
  R22's message, which a change made while the server was not running does not post (R21),
  and it rests on the lists and the room's members alone, so a restart does not end it
  (R29). The notice is ephemeral, and a system message and an edit of another user's
  message bring none, as R41 says of its own. An unauthorized sender is shown R41's
  notice instead, and not both. While XMPP is not running this notice is not shown, nothing
  being sent for another reason (Out of scope) (a Rocket.Chat decision).
- **R45** When a suspension begins, every remote user whose record has the suspended domain
  as `xmppFederation.origin` and is not offline MUST be set offline, stored and broadcast
  as [presence R2](presence.md) does for an `unavailable` presence, whether or not presence
  is enabled: their own `unavailable` can no longer arrive (R14). It happens when R22's
  messages are posted, and so not for a change made while the server was not running
  (R21). When the suspension ends nothing is restored: the user's next presence sets
  their status (a Rocket.Chat decision, Q20).
- **R24** A suspension MUST NOT remove anyone from a room or a DM: the subscriptions of the
  suspended domain's users in hosted rooms and DMs, and of local members in its mirrored
  channels, stay as they are, and local members keep reading and posting. A member removed
  or banned in Rocket.Chat while their domain is suspended loses or keeps their
  subscription as [hosted-muc R9, R20](hosted-muc.md) say, with nothing sent (R15) (a
  Rocket.Chat decision).
- **R25** When a suspension ends, every local member of each mirrored channel it affected,
  except those banned from it or unauthorized (R7), MUST be joined into the remote room
  again, as [remote-muc R4](remote-muc.md) rejoins on service start. Nothing else is
  rebuilt for the domain: its users are occupants of hosted rooms again when their clients
  next join, and nothing is sent on our own initiative to bring them back or to tell them
  they were dropped, as after a restart
  ([ADR 0012](../adr/0012-core-state-is-ephemeral-and-rebuilt-from-the-database.md)).
  What a message or a ping from one who has not joined again gets is for
  [hosted-muc](hosted-muc.md) and [ping](ping.md) to say. A DM resumes with the next
  message either side sends. The history a room replays on
  that join is stored as on any join ([remote-muc R10](remote-muc.md)), what was said there
  during the suspension included: a suspension cuts the connection, and what an allowed
  room relays is not checked (R34). Local members' own messages from that time stay unsent
  unless edited (R23, R44). The change of the lists that ends a suspension restarts
  nothing either (R14): no other room, occupant or session is touched (a Rocket.Chat
  decision, Q10, Q27).
- **R26** The beginning and the end of a suspension MUST each be logged by the service
  with the domain and the id of every room and DM affected. The entry does not name who
  changed the lists: the service is not told, and Rocket.Chat already records every change
  of a setting, with the administrator who made it, as a `settings.changed` audit event (a
  Rocket.Chat decision, Q11).

**Failure and restart**

- **R28** When the permission of a user of this server cannot be read, that user MUST be
  treated as unauthorized for the operation at hand: R2, R3 and R35 refuse with an API error and
  create nothing, the message of R4 is not sent, then or later unless it is edited once
  the permission is read and held (R44), and its author is shown R41's notice, the user is
  not registered
  or joined under R6 and R7, the presence R5 sends for them when presence is turned back on is `unavailable`,
  and a stanza addressed to them is handled as R9 to R13 say. The
  failure is logged with the user's id and, when it keeps them out of a room or ends
  their session in one, the id of that room. A message whose addressee cannot be looked up at all is answered as
  R10 says, since the server cannot tell that it names a user who can chat. An IQ or a
  presence whose addressee cannot be looked up MUST be handled as R11, R12 and R33 handle
  one addressed to a username that does not exist. A `probe` is the exception: when the
  addressee, their DM with the prober or their permission cannot be read, it MUST be left
  unanswered, as when the server is down, since the `unsubscribed` of R33 would end the
  partner's subscription for good over a failure that passes, and silence tells the
  prober nothing of who holds the permission (a Rocket.Chat decision). A stanza a remote
  room sends to the session of a member who has one is never answered with an error
  because a read failed, since a room removes an occupant whose address answers it with
  an error: the session takes it, and no permission is read for it. R1's read is for a
  stanza that reaches no session; a session exists only because the permission was last
  read as held, and a change of it ends the session (R7) (a Rocket.Chat decision, Q41). When the permission cannot be read as
  a change of it is applied (R1), the user MUST be treated as having lost it at once, as
  R6, R7 and R42 say. The read is not tried again on its own: what they lost comes back
  with what they next do, once a read finds that they hold the permission. Saving or
  editing a message in a hosted room publishes them (R6), saving or editing one in a
  mirrored channel joins them, as [remote-muc R8](remote-muc.md) joins for a saved message
  and, in the same PR as the code, for an edit, and their next change of status reaches their DM
  partners ([presence R1](presence.md)). The same holds for a user left out because the
  read failed when a room was registered or rejoined (a Rocket.Chat decision, Q29). A
  mirrored channel can so be left with no session, when the read fails for every member
  who had one: nothing arrives there until a member saves a message or the service
  restarts, and the history the room replays on that join is what catches the channel up
  ([remote-muc R10](remote-muc.md)). That cost is accepted, and the log entry is how it is
  found; whether such a member is joined again without posting is for
  [connection-recovery](../intents/connection-recovery.md) to settle (a Rocket.Chat
  decision). Nothing is
  admitted or sent because a check failed (a Rocket.Chat decision, Q24).
- **R32** When the allow and deny lists cannot be read, the lists read last MUST stay in
  force, and the read is tried again
  ([configuration-and-lifecycle R14](configuration-and-lifecycle.md)). A domain an
  administrator removed while the lists could not be read keeps federating until a read
  succeeds, and its suspension (R21, R22) begins then; a domain they added stays refused
  until then. This is the one place a failure leaves an authorization in force, and it is
  accepted so that a failed read does not cut off every authorized domain (a Rocket.Chat
  decision, Q13).
- **R46** When a suspension begins or ends and the rooms it affects cannot be read, or a
  system message (R22) or a status (R45) cannot be stored, the failure MUST be logged with
  the domain and, when it is known, the id of the room or user, and it is not tried again,
  at a restart included: a room left without its first message gets no second (R22), and
  a user left online stays so until the suspension has ended and their next presence
  arrives. The suspension holds either way, since the lists alone decide it (R14, R15).
  The same holds when the DM partners of R42 cannot be read: the failure is logged with
  the user's id, no `unavailable` is sent, and the partners keep the status they last
  received. The log entry is the record of what a room's history then lacks (a
  Rocket.Chat decision, Q33).
- **R29** No refusal this spec makes rests on what the server remembers. After a restart of the service,
  a JID refused before MUST be refused again, an unauthorized user MUST be neither an
  occupant (R6) nor joined (R7), and a suspension that was in effect MUST still be in
  effect, with no new system message (R22). What a change does once, when it is applied,
  is not made up for at a start (R1, R21)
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
- A system message or a log entry for a user who loses or regains the permission: R41's
  notice to the user is all that marks it (a Rocket.Chat decision).
- Telling the remote side about a suspension. Its servers see connections refused (R14) and
  nothing else; its users are told nothing.
- Delivering after a suspension what was posted during it: there is no queue (R23). An
  edit made after it is the one thing that carries such a message over (R44).
- Deleting a message that was never sent (R4, R23) once its author may federate again or
  the suspension has ended: whether a retraction is sent is
  [message-retraction](message-retraction.md) Q7. While the author is unauthorized or the
  domain suspended, R5 and R15 send none.
- File links during a suspension: [file-transfer R1](file-transfer.md) has a link sent
  before it stop working when it begins.
- Ending a file link when its author loses the permission. A link sent while they held it
  keeps working until it expires or its message is deleted
  ([file-transfer R1](file-transfer.md)): it was delivered to a domain that may still
  receive, as their earlier messages were, and R5 only keeps them from sending another
  (a Rocket.Chat decision, Q35).
- The status Rocket.Chat shows for a remote user whose every local DM partner is
  unauthorized or deactivated: R12 ignores their presence, so it stays as it last was, as
  it does for a user whose server went down (a Rocket.Chat decision, Q26).
- The verified email domain Matrix federation can require of a user
  (`Federation_Service_Validate_User_Domain`): the permission here is the role grant alone
  (R1).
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
- Display names and room nicks, in both directions, which the intent asks for: left to a
  spec of their own. Until it is agreed, a remote user is named as
  [addressing R10](addressing.md) says, and a local member occupies a room under their
  username ([hosted-muc R16](hosted-muc.md), [remote-muc R2](remote-muc.md)).
- Making up, at a start, for a change of the lists or of a permission made while the
  server was not running. The server keeps no record of what held before it started
  ([ADR 0012](../adr/0012-core-state-is-ephemeral-and-rebuilt-from-the-database.md)), so
  the lists and the permission are enforced from that start, and what a change does
  once is not done: no system message, no offline status, no log entry, no presence
  (R1, R21, R22).
- Telling DM partners of a permission lost or regained while the service was stopped or
  while the partner's domain was suspended (R42, R15): no presence is sent when the
  service stops or starts or when a suspension ends, which [presence](presence.md) Q1 and
  Q2 leave open. Such a partner shows the user's status as it last received it (a
  Rocket.Chat decision, Q31).
- Restoring the subscription of a DM partner whose server probed a user while they were
  unauthorized. The `unsubscribed` that answers the probe (R33) ends it on the partner's
  server, as it does for a username nobody holds, and the presence R42 sends once the
  user holds the permission again does not bring it back: the partner sees them offline
  until they ask again, and their `subscribe` is then accepted as
  [presence R3](presence.md) says. Messages resume on their own (a Rocket.Chat decision,
  Q32).
- Deactivating or deleting the record of a remote user: Rocket.Chat refuses both
  ([ADR 0006](../adr/0006-remote-users-are-local-users-keyed-by-bare-jid.md)).
  The lists are the only gate on remote identities, and R30 is about users of this server
  (a Rocket.Chat decision, Q30).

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
  A `subscribe` is ignored, as RFC 6121 §8.5.1 requires for every missing account; a
  `probe` is answered `unsubscribed`, as for a missing account: R33.
- **Q3** ~~A `<message/>` without a body addressed to an unauthorized user or to a username
  that does not exist: an invitation (R13), a chat state, a receipt. Is it answered
  `service-unavailable`, or ignored as [chat-states R5](chat-states.md) says for a chat
  state to a missing username?~~ Answered, with no other effect: R31.
- **Q4** ~~An account on a refused domain that reaches us through an allowed one: an
  occupant of a remote room on an allowed MUC domain whose disclosed real JID is on a
  refused domain, or an inviter there named by that room. Is the message dropped or stored
  under a per-room record, and is the invitation dropped or does the room stand in?~~
  Neither: the lists are applied to a domain, and who else is in an allowed room is not
  checked: R34.
- **Q5** ~~May an unauthorized user create an XMPP room, or be added to one? Matrix refuses
  both on the server; for XMPP the client hides the toggle and the server checks
  nothing.~~ No, as Matrix: R35.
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
- **Q17** ~~What an unauthorized user does to a hosted room, not as an occupant: removing or
  banning a remote member, changing the topic, deleting the room, adding a local member
  who holds the permission. Sent, or kept in Rocket.Chat as R5 says?~~ All sent, since they
  are the room's stanzas and not the user's, but the topic, whose change is refused: R43.
- **Q18** ~~An edit of a message that was never sent (R4, R23), made once the author holds
  the permission again or the suspension has ended: is the correction sent? And is R41's
  notice shown when an unauthorized user edits a message that was sent before they lost
  the permission?~~ Sent, as any edit by an author who may federate, since nothing records
  which messages were sent; the notice is shown for every edit an unauthorized user makes of a
  message of their own: R41, R44.
- **Q20** ~~The status Rocket.Chat shows for the users of a suspended domain: one who was
  online when the suspension began stays online to local users until it ends.~~ Each is
  set offline when the suspension begins, and their next presence after it ends sets it
  again: R45.
- **Q21** ~~An unauthorized user who types a JID on a refused domain: R2 and R16 both apply
  and name different errors.~~ `error-not-authorized-federation`: R16.
- **Q22** ~~Is R41's notice shown when nothing would have been sent anyway, as for a message
  saved in a hosted room with no remote occupant?~~ Yes, for every message an unauthorized
  user saves in an XMPP room: R41.
- **Q23** ~~How does an unauthorized user come to be added to an XMPP room? R35 refuses every
  add and join through the API, yet R6 and R7 say they are not published or joined "when
  they are added". A test of those clauses has to pick a path R35 does not refuse: a
  default channel joined on sign-up, a channel synced from LDAP or a team, an import.~~
  None: they are skipped on every path, and those clauses of R6 and R7 are gone: R35.
- **Q24** ~~An IQ or a presence whose addressee cannot be looked up at all. R28 says it for a
  message only.~~ Handled as one addressed to a username that does not exist: R28.
- **Q25** ~~"Read as Matrix federation reads it" (R1): Matrix federation also requires a
  verified email at its server name when `Federation_Service_Validate_User_Domain` is on,
  and exempts its own remote users from the permission. Does the email check apply to
  XMPP, and is a Matrix remote user in an XMPP room an unauthorized user?~~ No to both:
  the permission is the role grant alone, and only users of this server are checked: R1.
- **Q26** ~~A remote user whose every local DM partner is unauthorized or deactivated: R12
  ignores their presence, so the status Rocket.Chat shows for them stays as it last was.
  Are they set offline, as R45 does for a suspension?~~ No, the stale status is accepted:
  Out of scope.
- **Q27** ~~When a suspension begins, do the remote occupants on other domains receive the
  `unavailable` of the suspended domain's occupants?~~ Yes: the lists are applied to the
  running server, only the suspended domain's occupants are removed, and the others
  receive their `unavailable`: R14, R23.
- **Q28** ~~A message that was never sent (R4, R23), deleted once its author holds the
  permission again or the suspension has ended: is a retraction sent? R44 settles the edit
  only.~~ Left to [message-retraction](message-retraction.md), as its Q7: Out of scope.
- **Q29** ~~The permission cannot be read as a change of it is applied (R1). R28 says it
  for the operation at hand only: does a user who is an occupant or has sessions keep
  them, or lose them at once, and is the read tried again?~~ They lose them at once and no
  read is tried again on its own: their next message or change of status restores them:
  R6, R28.
- **Q30** ~~An administrator can deactivate or delete the record of a remote XMPP user.
  Does that block the JID, or is it refused as for a Matrix remote user?~~ It is refused,
  as for any federated user, so there is nothing to block: Out of scope.
- **Q31** ~~A user loses the permission, or changes status, while a DM partner's domain is
  suspended: R42 sends that partner nothing, and nothing is sent when the suspension ends.
  Is their current presence sent then?~~ No, the stale status is accepted: Out of scope.
- **Q32** ~~A DM partner whose server probes a user while they are unauthorized is answered
  `unsubscribed` (R33), which ends the partner's subscription to them
  ([ADR 0018](../adr/0018-presence-probes-are-answered-for-dm-partners.md)), and a
  partner's server probes at each login. When the user holds the permission again, R42
  sends their presence to a partner that no longer subscribes to them, and nothing
  restores the subscription until the partner asks again
  ([presence R3](presence.md)). The intent has a restored authorization resume traffic
  with nothing to rebuild. Is that accepted, as an Out of scope entry and a departure
  under Motivation, or is the probe of a DM partner left unanswered instead, which then
  differs from the answer a username nobody holds gets?~~ Accepted: the partner asks
  again: Out of scope.
- **Q33** ~~A suspension begins or ends and the rooms it affects cannot be read, or a system
  message (R22), a status (R45) or the log entry (R26) cannot be written. R22 has a
  restart during the suspension post nothing, and a room that got no first message gets
  no second. Is the room left without its message, or does it get it on the next start or
  the next time the configuration is applied, as a change made while the service was
  stopped does? The same for the DM partners R42 cannot read when a permission is lost.
  Proposed: logged, and posted at the next start for each affected room that has none.~~
  Logged and not tried again: R46.
- **Q34** ~~A call that names several users, one of them unauthorized: a hosted room created
  with an unauthorized local user in its member list, or several users added at once. R35
  says the API refuses and no room is created, and R17 says so for a refused JID, but
  Matrix federation, which R35 follows, checks only the owner when the room is created.
  Is the whole call refused, creating no room and adding no one, or is that user alone
  left out? Proposed: the whole call is refused, as R17.~~ The whole call is refused; one
  that names no one skips them: R35.
- **Q35** ~~A file link sent before its author lost the permission.
  [file-transfer R1](file-transfer.md) ends a link when it expires, when its message is
  deleted and when the recipient's domain is suspended; the intent has a revoked
  authorization stop files at once. Does the link stop working when its author loses the
  permission, and work again when they hold it? Proposed: it keeps working until it
  expires, as an Out of scope entry here.~~ It keeps working until it expires: Out of
  scope.
- **Q36** ~~A member of a hosted room who holds the permission and is not an occupant, as
  after R28, is published when they save or edit a message (R6). Their typing is sent
  from `<room>/<username>` ([chat-states R7](chat-states.md)), a nick no remote occupant
  has seen join. Is it kept back without publishing them, as
  [remote-muc R8](remote-muc.md) does for a member without a session, or does it publish
  them? Proposed: kept back, and they are not published for it.~~ Kept back, and they
  are not published for it: R6.
- **Q37** ~~An inbound connection on which a domain the lists now refuse and one they still
  allow have both authenticated ([s2s-connectivity R6](s2s-connectivity.md)), as when a
  peer sends for its server domain and its MUC domain over one stream, which is R21's own
  example. R14 closes the connections of the first and keeps those of the second open. Is
  the stream closed with `policy-violation`, the allowed domain connecting again, or kept
  open with the refused domain no longer authenticated on it? Proposed: closed, since a
  stream error cannot be given to one domain of a stream.~~ Closed: R14.
- **Q38** ~~The allow list changes in the same application of the configuration as a setting
  that restarts the listener ([configuration-and-lifecycle R6](configuration-and-lifecycle.md)),
  as when one save changes both. The service is running and knows the lists it had. Is the
  suspension begun or ended as for a running server (R22, R23, R25, R26, R45), or is the
  restart a start, at which nothing is done (R21)? Proposed: as for a running server,
  since R21's reason is that the earlier lists are not known.~~ As for a running server:
  R21.
- **Q39** ~~A hosted room is registered again because its Rocket.Chat settings changed
  ([hosted-muc R2](hosted-muc.md)). R6 leaves an unauthorized user out "when the room is
  registered". Is each member's permission read again then? If it is, does an occupant
  whose read fails leave with an `unavailable`, and is a member R28 had left out published
  with a presence, though R28 says the read is not tried again on its own? Proposed:
  registering again changes nobody's occupancy; only a change of permission (R1) and a
  saved message (R6) do.~~ It changes nobody's occupancy: R6.
- **Q40** ~~Presence is turned back on while a user is unauthorized.
  [presence R9](presence.md) then sends every user's presence so that no partner keeps an
  old one, and R5 sends none for this user; R42 sent no `unavailable` if they lost the
  permission while presence was off. A partner who saw them online before it was turned
  off keeps showing them online. Is their `unavailable` sent to their partners when
  presence is turned back on, or is the stale status accepted as an Out of scope entry?
  Proposed: sent, R42's own reason being that no partner keeps showing them online.~~
  A presence is sent for every user, `unavailable` for an unauthorized one: R5.
- **Q41** ~~A stanza a remote room sends to a member's session while that member's
  permission cannot be read: R28 says "the session takes it or it is dropped" and does not
  say which, nor whether R1's read "for every stanza addressed to them" is made for a
  stanza that reaches a session at all. Proposed: the session takes it and no read is
  made, since the session exists only because the permission was last read as held, and a
  change of it ends the session (R7).~~ The session takes it and no read is made: R28.

## References

- RFC 6121 §4.3.2 (presence probes), §4.5 (unavailable presence), §8.5.1 (no such user)
- RFC 6120 §4.9.3.14 (`policy-violation`), §8.3.1 (error rules), §8.3.3.19
  (`service-unavailable`)
- XEP-0045 §7.2.2 (presence broadcast), §7.2.6 (members-only rooms), §7.14 (exiting a room)
- [ADR 0006](../adr/0006-remote-users-are-local-users-keyed-by-bare-jid.md),
  [ADR 0009](../adr/0009-one-remote-muc-session-per-local-member.md),
  [ADR 0012](../adr/0012-core-state-is-ephemeral-and-rebuilt-from-the-database.md),
  [ADR 0015](../adr/0015-remote-room-occupants-are-the-user-their-disclosed-jid-names.md),
  [ADR 0017](../adr/0017-reconfigure-restarts-the-listener-for-listener-settings-and-the-allow-list.md),
  [ADR 0018](../adr/0018-presence-probes-are-answered-for-dm-partners.md)
- [addressing](addressing.md),
  [direct-messages](direct-messages.md),
  [hosted-muc](hosted-muc.md), [remote-muc](remote-muc.md), [presence](presence.md),
  [s2s-connectivity](s2s-connectivity.md),
  [configuration-and-lifecycle](configuration-and-lifecycle.md),
  [file-transfer](file-transfer.md), [chat-states](chat-states.md),
  [message-corrections](message-corrections.md),
  [message-retraction](message-retraction.md), [ping](ping.md),
  [service-discovery](service-discovery.md)
- Intents: [federation-authorization](../intents/federation-authorization.md),
  [connection-recovery](../intents/connection-recovery.md),
  [scale-and-availability](../intents/scale-and-availability.md)
