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

Drafted; the open questions must be answered before the requirements that name them are
fixed.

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
  losing the permission does in R6, R7 and R8: they stop being an occupant of hosted rooms,
  their sessions leave remote rooms, and their subscriptions stay. Reactivating a user who
  holds the permission acts as holding it again does (a Rocket.Chat decision, Q14).

**What an unauthorized user cannot do**

- **R2** An unauthorized user who opens a DM by typing a bare JID MUST be refused with an API
  error (Q9), whether or not the JID already has a user record. No user record and no room
  is created ([direct-messages R7](direct-messages.md);
  [ADR 0006](../adr/0006-remote-users-are-local-users-keyed-by-bare-jid.md)).
- **R3** An unauthorized user who adds a JID to a hosted room, listing it when the room is
  created or adding it later, MUST be refused with the same API error. No user record and no
  subscription is created, and no invitation is sent
  ([hosted-muc R11](hosted-muc.md)).
- **R4** A message an unauthorized user saves in an XMPP room, whatever the room's role, is
  stored in Rocket.Chat and MUST NOT be sent to any XMPP entity, and neither is a later edit
  of it. It is not sent once the user holds the permission again either
  ([direct-messages R5](direct-messages.md), [hosted-muc R14](hosted-muc.md),
  [remote-muc R8](remote-muc.md); as [addressing R13](addressing.md) treats a user with no
  JID).
- **R5** No other stanza MUST be sent on behalf of an unauthorized user: no presence to
  their DM partners ([presence R1](presence.md)), no answer to a subscription request
  other than the one R9 gives, no chat state, receipt, retraction or file link. What they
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
  tells a prober who holds the permission (RFC 6121 §8.5.1). R10 to R13 say what that answer
  is where this spec sets it; Q2 covers the stanzas where the intent and the answer a
  missing account gets today disagree.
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
- **R13** A MUC invitation addressed to an unauthorized user, mediated or direct, MUST
  create no user record for the inviter and no mirrored channel, add the invitee to no room
  and start no join ([remote-muc R1, R2](remote-muc.md)). It is answered as R31 says.

**Refused domains**

- **R14** Nothing a refused domain sends MUST leave a user record, a room, a subscription or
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
  with that JID yet, MUST be refused with an API error (Q9). No user record and no room is
  created.
- **R17** A user who adds a JID on a refused domain to a hosted room MUST be refused with
  the same API error, whether the JID is listed when the room is created, in which case the
  room is not created, or added later. No user record and no subscription is created and the
  JID receives no invitation ([hosted-muc R11, R12](hosted-muc.md)).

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
  NOT carry it (XEP-0172 §3, §4.1). The name on messages, the name a remote user asserts,
  and names in rooms are Q6 and Q7.

**Usernames**

- **R20** A change of the username of a local user who has federated (Q8) MUST be refused
  with an API error (Q9), whether the user, an administrator or an API call asks for it; a
  directory sync that would rename them leaves the username as it is and logs the skip. The
  user's JID follows their username ([addressing R1](addressing.md)), so a rename would show
  their remote contacts and rooms a different person. A change of their name is not refused
  (a Rocket.Chat decision).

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
  restored" (Q9 for the message types and their author). The messages are not sent to any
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
  and a DM resumes with the next message either side sends. What the room replays on that
  join is Q10.
- **R26** The beginning and the end of a suspension MUST each be logged with the domain, who
  changed the lists, and the id of every room and DM affected (Q11).
- **R27** A file link sent before a suspension stops working when it begins, as
  [file-transfer R1](file-transfer.md) says.

**Failure and restart**

- **R28** When the permission of a user of this server cannot be read, that user MUST be
  treated as unauthorized for the operation at hand: R2 and R3 refuse with an API error and
  create nothing, the message of R4 is not sent, then or later, the user is not registered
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
- **Q2** A `subscribe` or a `probe` addressed to an unauthorized user. The intent says
  presence addressed to them is ignored, which is also what RFC 6121 §8.5.1 says for a
  `subscribe` to a missing account. But a username that does not exist is answered
  `unsubscribed` today, for a `subscribe` ([presence R3](presence.md) answers it to anyone
  who shares no DM) and for a `probe` ([chat-states R15](chat-states.md), RFC 6121 §4.3.2).
  Ignoring an unauthorized user alone tells a prober who they are, which the intent
  forbids. Either they get `unsubscribed` like a missing account, which R9 already implies,
  or every missing account is ignored too, which changes presence R3 and chat-states R15
  and lets a prober tell an existing user from a missing one by a `subscribe`. Proposed:
  `unsubscribed`, as R9 implies.
- **Q3** ~~A `<message/>` without a body addressed to an unauthorized user or to a username
  that does not exist: an invitation (R13), a chat state, a receipt. Is it answered
  `service-unavailable`, or ignored as [chat-states R5](chat-states.md) says for a chat
  state to a missing username?~~ Answered, with no other effect: R31.
- **Q4** An account on a refused domain that reaches us through an allowed one. A remote
  room on an allowed MUC domain may disclose that an occupant's real JID is on a refused
  domain ([remote-muc R6](remote-muc.md)), and a mediated invitation from it may name an
  inviter there ([remote-muc R1](remote-muc.md)). The intent says a refused domain leaves no
  user record. Is such an occupant's message dropped, or stored under the per-room record
  `<nick>#<room JID>` as when no JID is disclosed? Does the room stand in for such an
  inviter, as remote-muc R1 does for an inviter on our own domain, or is the invitation
  dropped? Proposed: the message is not stored and the room stands in for the inviter.
- **Q5** May an unauthorized user create an XMPP room, or be added to one? Matrix refuses
  room creation without `access-federation` on the server; for XMPP the client hides the
  toggle and the server checks nothing. Under R6 and R8 they can be a member who reads and
  whose messages stay local. Proposed: creating one is refused with R2's error; being added
  by someone else is allowed.
- **Q6** Display names in DMs. XEP-0172 §4.2 puts `<nick/>` on the first message to a
  contact and not on later ones; the server keeps no chat session beyond what
  [chat-states R8](chat-states.md) defines. Is "first" the first message in the DM room,
  the first since a restart, or every message? And inbound: does a `<nick/>` on a remote
  user's `subscribe` or message rename their record? [ADR
  0015](../adr/0015-remote-room-occupants-are-the-user-their-disclosed-jid-names.md)
  decides that a DM never renames anyone and that the name follows the last room nick
  ([addressing R10](addressing.md)), so a yes needs an ADR that supersedes it and a rule for
  which of the two names wins.
- **Q7** Display names in rooms. A remote user already shows the nick they chose
  ([addressing R10](addressing.md)). A local member's nick is their username, in hosted
  rooms ([hosted-muc R2](hosted-muc.md)) and remote ones
  ([ADR 0009](../adr/0009-one-remote-muc-session-per-local-member.md)). Does "ours carry
  ours" mean the nick becomes the Rocket.Chat name? Names are not unique, so two members
  could clash on a nick ([hosted-muc D5](hosted-muc.md#d5-a-rocketchat-member-takes-the-nick-of-an-xmpp-occupant)),
  and the nick would change with the name. Proposed: the nick stays the username, and
  local names travel in DMs only.
- **Q8** When has a user "federated" for R20? Being a member of an XMPP room now is
  readable from the database, but a user who left every such room is still known by their
  JID to remote contacts. Having ever been a member, or ever sent a stanza, needs a mark
  stored on the user. Proposed: a mark set the first time a stanza is sent on their behalf
  or a hosted room publishes them, never cleared.
- **Q9** Names. The API errors of R2 and R3, of R16 and R17, and of R20, such as
  `error-xmpp-federation-not-allowed`, `error-xmpp-domain-not-allowed` and
  `error-xmpp-federated-user-rename`. The system message types of R22, such as
  `xmpp-federation-suspended` and `xmpp-federation-restored`, and their author: the
  administrator who changed the lists, or a system user.
- **Q10** History after a suspension. A remote room replays its recent history when a
  session joins, and that is stored like any message ([remote-muc R10](remote-muc.md)), so
  the rejoin of R25 brings in what was said there while the domain was suspended. Is that
  wanted, given that nothing is accepted from a suspended domain, or is the rejoin made
  without history, or with history since the suspension ended?
- **Q11** Where R26 logs, and who "made the change". The service learns that a setting
  changed, not who changed it. Is the service log enough, with the actor left to
  Rocket.Chat's own record of setting changes, or does the entry belong in the audit log?
- **Q12** Does a user who loses the permission see anything? R22's messages name a domain.
  A DM of theirs goes silent in both directions with nothing in its history, and their
  messages in rooms stay local without a word. Should their DMs, or the user themself, get
  a notice, and should their XMPP DM partners receive an `unavailable` presence when the
  permission is lost, so none keeps showing them online? R5 sends nothing as written.
- **Q13** ~~The lists cannot be read. Today the server keeps running with the lists it last
  read and tries again, so a domain an administrator just removed keeps federating until a
  read succeeds. The intent says nothing fails open. Does a failed read stop the server
  until the lists can be read, or does the last list read stand?~~ The last list read
  stands: R32.
- **Q14** ~~Is a deactivated user one who cannot chat over XMPP? Today a message to them is
  stored in their DM like any other. Do R4 to R7 apply to them as to an unauthorized user,
  and does R9 answer every other stanza addressed to them as for a username that does not
  exist?~~ Yes to all three: R10, R30.

## References

- RFC 6121 §4.3.2 (presence probes), §8.5.1 (no such user)
- RFC 6120 §4.9.3.14 (`policy-violation`), §8.3.1 (error rules), §8.3.3.19
  (`service-unavailable`)
- XEP-0045 §7.2.2 (presence broadcast), §7.2.6 (members-only rooms), §7.14 (exiting a room)
- XEP-0172 §3 (format), §4.1 (presence subscription requests), §4.2 (message exchange), §6
  (former usages)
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
