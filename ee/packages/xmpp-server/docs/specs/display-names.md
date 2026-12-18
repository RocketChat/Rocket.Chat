---
status: draft
standards: [RFC 6122, XEP-0045, XEP-0172]
adrs: [0009, 0015]
code: []
tests: []
---

# Spec: Display names

## Summary

People see each other's names across the federation boundary, not their addresses. An XMPP
user sees a Rocket.Chat user under their Rocket.Chat name: in a DM, on a subscription
request, and as their nick in a room. A Rocket.Chat user sees an XMPP user under the name
that user last gave. A name that changes on either side reaches the other. The address stays
what it was: the username on our side, the bare JID on theirs.

## Motivation

[Intent: per-identity federation authorization](../intents/federation-authorization.md),
which asks that "display names travel in both directions: remote users show theirs, and ours
carry ours". Today a local user shows up on the XMPP side under their username, and a remote
user's record is named by the nick they were last seen under in a room, or by their bare
JID. The requirements were drafted in
[federation-authorization](federation-authorization.md) and moved here, since none of them
decides who may federate.

## Behaviour

**In DMs and subscription requests**

- **R1** The `subscribe` the server sends on behalf of a local user
  ([presence R3](presence.md)) MUST carry
  `<nick xmlns='http://jabber.org/protocol/nick'/>` with the user's Rocket.Chat name, or
  their username when they have no name. A presence that is not a subscription request MUST
  NOT carry it (XEP-0172 §3, §4.1).
- **R2** Every `chat` message with a body sent on behalf of a local user to a DM partner,
  a correction included ([direct-messages R5, R9](direct-messages.md)), MUST carry the same
  `<nick/>` as R1, so a name the user changes reaches the partner with their next message.
  A message without a body carries none. Sending it on every message goes beyond
  XEP-0172 §4.2, which asks for it on the first message to a contact and says nothing of
  later ones: the server
  keeps no record of what a partner already knows. direct-messages R5 changes in the same
  PR as the code (a Rocket.Chat decision, Q1; XEP-0172 §3, §4.2).
- **R3** A `<nick/>` that is not empty, on a `chat` or `normal` message from a remote user
  that is stored ([direct-messages R1](direct-messages.md)) or, while presence is enabled
  ([presence R5](presence.md)), on a `subscribe` from a remote user who has a user record,
  MUST become that user's display name. The latest name
  a remote user gave wins, wherever they gave it: this `<nick/>`, or the nick they were last
  seen under in a room ([addressing R10](addressing.md)). A stanza that is refused or
  answered as [federation-authorization R9](federation-authorization.md) says renames no
  one, a `subscribe` creates no record, and a `<nick/>` on a
  `groupchat` message is not read, since a room's occupants are named by their nick. The
  username stays the bare JID, which is what tells apart two users who give the same name
  (XEP-0172 §7). addressing R10 changes in the same PR as the code, which also adds an ADR
  that supersedes [ADR
  0015](../adr/0015-remote-room-occupants-are-the-user-their-disclosed-jid-names.md),
  keeping its decision but for "a DM never renames anyone" (a Rocket.Chat decision, Q1;
  XEP-0172 §3, §5).

**In rooms**

- **R4** On the XMPP side a user's Rocket.Chat name is their nickname and their username
  is their JID, for local users as for remote ones
  ([addressing R1, R3, R10](addressing.md)). A local member MUST occupy a hosted room, and
  join a remote room, under their name as nick, or under their username when they have no
  name: remote occupants see `<room>@<MUC domain>/<name>`, and the member's messages come
  from it. [hosted-muc R2, R14, R16](hosted-muc.md), [remote-muc R2](remote-muc.md) and
  [chat-states R7](chat-states.md), which put the username there, change in the same PR as
  the code, which also adds an ADR that supersedes
  [ADR 0009](../adr/0009-one-remote-muc-session-per-local-member.md), keeping its decision
  but for the nick. R5 and R6 say what happens when the name cannot be the nick and when
  it changes (a Rocket.Chat decision, Q2; XEP-0045 §7.2).
- **R5** A local member MUST occupy a room under their username instead of their name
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
  name, the holder MUST move to their own username first, announced as R6 announces a
  changed nick, and the member takes it.

  A member never takes their name from a remote occupant who holds it. Their username is
  another matter: a remote occupant who holds it as nick is removed and the member takes
  it, as [hosted-muc R23](hosted-muc.md) says. The entry "Nick conflicts" under Out of
  scope in [remote-muc](remote-muc.md) changes in the same PR as the code (a Rocket.Chat
  decision, Q3, Q5; XEP-0045 §7.2.2, §7.2.8, §7.6, §17.1).
- **R6** When a local user's name changes, their nick MUST change at once in every room
  they occupy, as Matrix federation sends a changed display name to its rooms. The remote
  occupants of a hosted room receive the member's `unavailable` presence from the old nick,
  with status code 303 and the new nick in `<item/>`, and then their presence from the new
  nick. In a remote room the member's session sends its presence to
  `<room JID>/<new nick>`, and a `conflict` in answer puts it under the username (R5). A
  new name that cannot be the nick puts the member under their username the same way, and
  a member already under their username whose new name can be the nick takes it. The entry
  "nick changes (status 303)" under Out of scope in [hosted-muc](hosted-muc.md) changes in
  the same PR as the code (a Rocket.Chat decision, Q4; XEP-0045 §7.6).

## Design

Decided in the plan.

## Out of scope

- Who may federate, and what is sent on behalf of a user who may not:
  [federation-authorization](federation-authorization.md). Nothing here is sent for a user
  that spec keeps silent (its R5), and such a user occupies no room (its R6, R7).
- A change of username: [federation-authorization R20](federation-authorization.md) refuses
  it while the user is a member of an XMPP room, so a nick that is a username changes only
  as R5 and R6 say.
- Telling contacts of a changed name (XEP-0172 §4.3, which needs PEP), `<nick/>` in rooms
  and in invitations (XEP-0172 §6 discourages it), and vCards (XEP-0054, XEP-0292).
- A nick change a remote occupant of a hosted room asks for (XEP-0045 §7.6): R6 changes
  the nicks of local members only, and [hosted-muc](hosted-muc.md) keeps the rest out of
  scope.
- Registering with a remote room and asking it for a reserved nick (XEP-0045 §7.10, §7.12):
  the nick is the member's name or username (R4).

## Known defects

None; not implemented.

## Open questions

Q1 to Q5 were asked and answered in
[federation-authorization](federation-authorization.md), before display names moved to
this spec; they are no longer listed there.

- **Q1** ~~Display names in DMs. Is the `<nick/>` of XEP-0172 §4.2 sent on the first message
  in the DM room, the first since a restart, or every message? Does a `<nick/>` on a remote
  user's `subscribe` or message rename their record, which [ADR
  0015](../adr/0015-remote-room-occupants-are-the-user-their-disclosed-jid-names.md)
  decides against?~~ On every message, and the latest name a remote user gave always wins:
  R2, R3.
- **Q2** ~~Display names in rooms. A local member's nick is their username, in hosted rooms
  and remote ones. Does "ours carry ours" mean the nick becomes the Rocket.Chat name?~~
  Yes: the name is the nickname and the username is the JID, everywhere: R4.
- **Q3** ~~Nick clashes under R4: two local members who share a name, a name a remote
  occupant already holds as nick, a remote room that answers `conflict`, and a name that
  cannot be a nick.~~ The member occupies the room under their username: R5.
- **Q4** ~~A name that changes while its user is in rooms: announced at once (XEP-0045
  §7.6), or kept until the service restarts or the member joins again?~~ At once, as Matrix
  federation does: R6.
- **Q5** ~~A name that cannot be a nick for a reason R5 does not list: one that is not a
  valid resourcepart, one a remote room refuses with an error other than `conflict`, one a
  remote room rewrites (status 210), and a member whose username another local member
  holds as their name.~~ The username in the first two, the room's nick in the third, and
  the holder of the name moves to their own username in the fourth: R5.
- **Q6** Which refusals of a remote room send the join again under the username (R5)? R5
  says `conflict` "or any other error that names the nick, such as" `jid-malformed` and
  `not-acceptable`, an open list, and Q5's answer reads as any error but `conflict`.
  Proposed: `conflict`, `jid-malformed` and `not-acceptable` only, the ones XEP-0045
  §7.2.1, §7.2.8 and §7.12 tie to the nick; any other error is a failed join at once.
- **Q7** A changed name a remote room does not take (R6). R6 says what a `conflict`
  does. XEP-0045 §7.6 also has a room whose nicks are locked down answer `not-acceptable`,
  and has a room modify the nick (status 210); and the change to the username can be
  refused in turn. Proposed: any error puts the session under the username, a 210 is
  obeyed as in R5, and a session whose change to the username is refused too stays under
  the nick the room still holds it under, logged, with nothing tried again.
- **Q8** A member who occupies a room under their username because another occupant held
  their name (R5): when that occupant leaves, changes nick or loses the federation
  permission ([federation-authorization R6](federation-authorization.md)), does the member
  take their name? Proposed: no, they keep the username until their own name changes (R6)
  or the room is registered or joined again.
- **Q9** An edit of a message sent under an earlier nick. After R6 changes a member's
  nick, a correction of an older message comes from another occupant JID than the message
  it replaces, which XEP-0308 does not allow
  ([message-corrections](message-corrections.md), Out of scope): remote clients show it as
  a new message or drop it. Sent anyway, as
  [federation-authorization R44](federation-authorization.md) sends a correction of a
  message the peer never received, or kept back?
- **Q10** Which stanzas does "refused" name in R3's "a stanza that is refused or answered
  as federation-authorization R9 says renames no one"? A `subscribe` from a remote user who
  has a record and shares no DM with the addressee is answered `unsubscribed`
  ([presence R3](presence.md)). Proposed: it renames them, and "refused" names only a
  stanza for which [addressing R11](addressing.md) stores nothing.

## References

- RFC 6122 §2.4 (resourcepart)
- XEP-0045 §7.2 (entering a room), §7.2.2 (presence broadcast), §7.2.8 (nickname conflict),
  §7.6 (changing nickname), §17.1 (addresses, which holds the rules for room nicknames)
- XEP-0172 §3 (format), §4.1 (presence subscription requests), §4.2 (message exchange), §5
  (implementation notes), §6 (former usages), §7 (security considerations)
- [ADR 0009](../adr/0009-one-remote-muc-session-per-local-member.md),
  [ADR 0015](../adr/0015-remote-room-occupants-are-the-user-their-disclosed-jid-names.md)
- [federation-authorization](federation-authorization.md), [addressing](addressing.md),
  [direct-messages](direct-messages.md), [hosted-muc](hosted-muc.md),
  [remote-muc](remote-muc.md), [presence](presence.md), [chat-states](chat-states.md),
  [message-corrections](message-corrections.md)
