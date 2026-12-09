---
status: draft
standards: [XEP-0085, XEP-0030, XEP-0045, XEP-0115, RFC 6121]
adrs: [0006, 0009, 0010, 0012, 0015]
code: []
tests: []
---

# Spec: Chat states

## Summary

A Rocket.Chat user sees when their XMPP contact is typing, and the XMPP contact sees when
the Rocket.Chat user is, in DMs and in XMPP rooms. XEP-0085 Chat State Notifications is
the mechanism, and the server publishes entity caps so that XMPP clients know to use it; Rocket.Chat
already has typing indicators on both the client and the server side.

## Motivation

Typing indicators are the most visible day-to-day signal after messages themselves, and
every XMPP client shows them. Rocket.Chat publishes a user's activity in a room as the
broker event `room.user-activity`, which the Matrix service already consumes, and renders
remote activity through the same stream clients listen to. The mapping costs little.

The server has no client-to-server connections: a local user's XMPP client is their
Rocket.Chat client. The server sends chat states on their behalf only from the activity
that client reports, and never makes one up, which is what XEP-0085 §5.8 forbids servers
to do.

This spec predates the intent stage, so no intent produced it.

## Behaviour

**Direct messages**

- **R1** Unless R8 has stopped chat states to that partner, each time a local user's
  activity in a room with role `dm` is reported with `user-typing`, including the repeats
  the client sends while the user types, a `<message type='chat'/>` without a body, whose
  only child is `<composing xmlns='http://jabber.org/protocol/chatstates'/>`, MUST be sent
  from their JID to `xmppFederation.with`, except when `<composing/>` is already the last
  state sent (R18) to that partner for that room (the once-per-change rule). When R18 owes
  `<active/>` to that partner for that room, a standalone `<active/>` and then
  `<composing/>` MUST be sent instead. This holds before the partner's support is known
  too, in a new DM or after a restart (R8): a standalone `<composing/>` then goes out
  before any message, and a partner that does not support chat states ignores it. That
  departs from the SHOULD of XEP-0085 §5.1 that what goes out before a reply carry
  `<active/>`, and Gajim sends none to a contact whose caps do not list them; it is a
  Rocket.Chat decision, so that the partner sees the user type their first message
  (XEP-0085 §2, §5.1, §5.3, §5.6).
- **R17** When a local user's activity in a room with role `dm` loses `user-typing` while
  `<composing/>` is the last state sent (R18) to that partner for that room, and within 2
  seconds that user neither sends a message with a body in that room nor regains
  `user-typing`, `<paused/>` MUST be sent the way R1 sends `<composing/>` at the end of
  those 2 seconds, or a standalone `<active/>` in its place when R18 owes one, unless R8 has
  stopped chat states to that partner by then. A message sent within the window cancels
  that `<paused/>`; when it carries `<active/>` (R2), a stop that follows it sends nothing,
  since `<active/>` is then the last state sent. The window runs while R12 or R13 holds
  sending back too: what is due at its end goes out only if sending is on by then
  (XEP-0085 §2, §5.3; the 2 seconds are a Rocket.Chat decision).
- **R18** The last state sent from a local user to a partner for a room is the last chat
  state that went out from that user to them for that room, standalone or on a message with
  a body; a message that goes out without one because of R8, R12 or R13 leaves it
  unchanged. In a room (R7, R11), it is kept for each member and room instead, whoever the
  occupants are. Such a message, sent while `<composing/>` is the last state sent, makes
  `<active/>` owed from that user, to that partner or in that room, until one goes out,
  since sending a message is a trigger for `active`. Both are kept across an R8 stop and
  across R12 and R13 being turned off and on. A standalone chat state MUST NOT be sent
  when it is the last state sent, and while `<active/>` is owed, the next standalone state
  MUST be that `<active/>`, as R1, R12 and R17 send it (XEP-0085 §2, §5.3, §5.6). That
  standalone `<active/>` departs from the SHOULD of §5.6 that a standalone notification be
  a state other than `active`: a `<paused/>` would also end `composing` under §5.3, but
  would misstate what happened, since the user sent a message (§2).
- **R2** Every outbound `chat` message with a body ([direct-messages R5, R9](direct-messages.md))
  MUST carry `<active/>` and no other chat state, unless R8 has stopped chat states to that
  partner. direct-messages R5 and its Out of scope entry on chat states change in the same
  PR as the code (XEP-0085 §5.1, §5.3, §5.6).
- **R3** An inbound `<message/>` of type `chat` or `normal` carrying `<composing/>`, with or
  without a body, from a JID whose bare JID is `xmppFederation.with` of an existing DM room
  with the addressed local user, MUST show the sender as typing in that room, the same way
  a local user's typing is shown, and keep showing them until the indicator is cleared,
  past the client's own expiry if need be. The partner's resources share one indicator,
  which follows the chat state received last from any of them. The indicator MUST be
  cleared when the partner, from any resource, sends any other chat state (`active`,
  `paused`, `inactive`, `gone`) or a message with a body and no chat state; when an
  `unavailable` or `error` presence comes from the partner's bare JID while presence is
  enabled ([presence R5](presence.md)); and when 30 seconds pass with no new chat state
  from them. Any other presence, a resource going `unavailable` included, leaves it as it
  is, even when [presence R2](presence.md) shows the partner offline on that stanza: a
  partner whose only client disconnects is shown offline and typing for up to 30 seconds,
  since presence R2 does not tell resources apart and following it would clear typing
  while another of their devices is in use (XEP-0085 §2, §5.3, §5.4, §8; the display is a
  Rocket.Chat decision, matching Gajim, which keeps one chat state per contact).
- **R4** Chat states MUST NOT be stored, neither as a message nor on one: a stanza carrying
  only a chat state is not a message ([direct-messages R3](direct-messages.md)), and the
  chat state on a message with a body is dropped when that message is stored (XEP-0085
  §5.8).
- **R5** A chat state addressed to a local user from a JID that is not the partner of an
  existing DM room with them, or to a username that does not exist, MUST be ignored: the
  chat state creates no DM room, shows no indicator and is answered with no error. A
  message with a body that carries it is still handled by
  [direct-messages R1, R2](direct-messages.md) as if it carried no chat state (a
  Rocket.Chat decision, matching direct-messages R2).
- **R6** A `disco#info` without a node on a local user's bare JID, from a JID whose bare JID
  is `xmppFederation.with` of an XMPP DM room with that user, MUST be answered by the
  server on the user's behalf with identity `account`/`registered` and the features
  `http://jabber.org/protocol/disco#info`, `http://jabber.org/protocol/caps` and
  `http://jabber.org/protocol/chatstates`, together with the feature of every other
  implemented capability whose standard has a local user's entity advertise it: today
  `urn:xmpp:message-correct:0` ([message-corrections](message-corrections.md)) and
  `jabber:x:conference` ([remote-muc](remote-muc.md)), each of which gains a requirement
  naming its feature in the same PR as the code. The same query from any other JID, or on a
  username that does not exist, MUST be answered `service-unavailable`. The server domain's
  features stay those of [service-discovery R1](service-discovery.md); service-discovery R8
  and its Out of scope entry on XEP-0115 change in the same PR as the code (XEP-0030 §3.1,
  §8; XEP-0085 §4; XEP-0115 §7).

**Rooms**

- **R7** When a local member's activity in a room with role `host-muc` is reported with
  `user-typing` or loses it, the chat state R1 or R17 would send MUST be sent instead as a
  `groupchat` without a body, from `<room>/<username>` to every remote occupant, under the
  same once-per-change and `<paused/>` window rules. In a room with role `remote-muc` it MUST be sent to the
  remote room from the member's session; a member without a session sends nothing
  ([remote-muc](remote-muc.md), [ADR 0009](../adr/0009-one-remote-muc-session-per-local-member.md)).
  A private message to an occupant, chat state or not, is still refused as
  [hosted-muc R17](hosted-muc.md) says (XEP-0085 §5.5; XEP-0045 §7.4).
- **R9** A `groupchat` without a body, from a current occupant of a hosted room and
  carrying a chat state, MUST be reflected to every remote occupant under the occupant's
  nick, with its original id when it has one and the sender included, as [hosted-muc
  R13](hosted-muc.md) does for a message with a body. A `groupchat` from a current
  occupant, with or without a body, MUST show or clear typing for the occupant's user in
  the Rocket.Chat room as R3 says for a DM partner, except that `gone` does not change the
  indicator, and the occupant leaving the room clears it, since their `unavailable` comes
  from their occupant JID, not a bare JID (XEP-0045 §7.4, §7.14, §17.2; XEP-0085 §5.5).
- **R10** A `groupchat` from a remote room, with or without a body, from a nick that none
  of our members' sessions in that room holds, MUST show or clear typing in the mirrored
  channel for the user that remote-muc R6 resolves for that nick, as R9 says. A chat state
  the room reflects from one of our members' nicks is ignored, since that member's typing
  is already shown locally. An occupant the session tracks ([remote-muc R11](remote-muc.md))
  who has no user record yet is shown as the record remote-muc R6 would create for them
  would be: under their nick, or under that record's username where the workspace shows
  usernames. No record is created for it. Their indicator is cleared under the name it was
  shown with, even when their first message has created the record in between. When
  several members' sessions receive copies of the same states, the indicator follows the
  latest copy received for that occupant in that room, whichever session received it, and a
  copy of the state already shown changes nothing
  ([ADR 0015](../adr/0015-remote-room-occupants-are-the-user-their-disclosed-jid-names.md);
  XEP-0085 §5.5).
- **R11** A message with a body that a local member sends to a hosted room's remote occupants
  ([hosted-muc R14](hosted-muc.md)) or to a remote room MUST carry `<active/>`. The
  reflection of a remote occupant's message with a body ([hosted-muc R13](hosted-muc.md))
  MUST carry the chat state the occupant put on it, if any. R8 does not apply in rooms.
  hosted-muc R13 and R14 and [remote-muc R8](remote-muc.md) change in the same PR as the
  code (XEP-0085 §5.3, §5.5; XEP-0045 §17.2).

**Negotiation**

- **R8** When a remote partner replies to a local user with a `chat` or `normal` message
  with a body and no chat state, no further chat state, `<active/>` included, MUST be sent
  from that local user to that partner until the partner sends a message carrying a chat
  state again. The partner's message is a reply when a chat state has been sent from that
  local user to that partner since chat states last stopped to them; a message without a
  chat state that is not a reply changes nothing. A stop, the last state sent and an owed
  `<active/>` (R18) last only while the service runs ([ADR 0012](../adr/0012-core-state-is-ephemeral-and-rebuilt-from-the-database.md)):
  after a restart, each partner is treated as a new chat session, so the next message
  carries `<active/>` and a reply without a chat state stops them again (XEP-0085 §5.1).

**Settings**

- **R12** An admin setting, `XMPP_Server_Chat_States_Enabled`, on by default, MUST turn
  chat states on and off for the workspace. It takes precedence over every other
  requirement in this spec. While it is off, no chat state is sent for any user, a hosted
  room's reflections (R9, R11) included, no inbound chat state shows an indicator, and
  `http://jabber.org/protocol/chatstates` is left out of the answers of R6 and R15 and out
  of the features R14 hashes. Turning it off MUST clear at once the indicators R3, R9 and
  R10 show. Once it is turned back on, a user still typing sends `<composing/>` at the
  next report, unless R1's once-per-change rule holds it back. A user not typing then,
  while `<composing/>` is the last state sent (R18) from them to a partner for a room,
  MUST send that partner what R17 sends at the end of its window: `<paused/>`, or a
  standalone `<active/>` when R18 owes one, unless R8 has stopped chat states to that
  partner. It goes out at once, in rooms as R7 sends it, unless R17's window is still
  open, in which case R17 sends it at the window's end. A stop under R8 is kept, since it
  records what the partner sends, not what we choose (XEP-0085 §2, §4; a Rocket.Chat
  decision, as Matrix federation's `Federation_Service_EDU_Process_Typing`).
- **R13** A per-user preference, `xmppSendChatStates` in the user's
  `settings.preferences`, on by default, MUST let each local user stop sending chat
  states. It takes precedence over the requirements that send chat states (R1, R2, R7,
  R11, R17, R18). While it is off for a user, no chat state, `<active/>` included, is sent
  on their behalf in DMs or rooms; they still see the typing of room occupants and of
  partners whose clients go by the caps R14 still publishes for them, such as Gajim. A
  partner whose client follows the implicit negotiation of XEP-0085 §5.1 stops sending
  them chat states, since their messages carry none; that is accepted, since R14 publishes
  one set of features for every user. Turning it back on resumes sending as R12 says
  (XEP-0085 §5.2, §9).

**Capabilities**

- **R14** Every presence a local user sends to a DM partner
  ([presence R1](presence.md)) MUST carry
  `<c xmlns='http://jabber.org/protocol/caps' hash='sha-1' node='<node>' ver='<ver>'/>`,
  where `<node>` is a URI that names Rocket.Chat, and `<ver>` is generated by the method of
  XEP-0115 §5.1 from the identity and features R6 answers. When R12's setting changes
  those features while presence is enabled ([presence R5](presence.md)), the current
  presence of every local user whose status presence R1 sends as available, carrying the
  new `<ver>`, MUST be sent to each of their DM partners. When presence is turned back on,
  the current presence of every local user, `unavailable` included, MUST be sent to each of
  their DM partners, so that no partner keeps a `<ver>` or an availability from before;
  R16 says why this presence behaviour is specified here. presence R1 and R5 change in the
  same PR as the code (XEP-0115 §5.1, §6.1, §9.1).
- **R15** A `disco#info` with node `<node>#<ver>`, carrying the current `<ver>`, on a local
  user's bare JID MUST be answered to the requesters R6 answers with the same identity and
  features, echoing the node. Any other node from those requesters is answered
  `item-not-found`. Every other requester gets `service-unavailable`, as in R6. A
  `disco#info` to a full JID of a local user, with or without a node, from any requester,
  MUST be answered `service-unavailable`, as [service-discovery R8](service-discovery.md)
  answers it today: R14's caps go out from the bare JID (XEP-0115 §6.2; XEP-0030 §3.1,
  §3.2, §7, §8).
- **R16** While presence is enabled ([presence R5](presence.md)), a local user's current
  presence, carrying R14's caps, MUST be sent to a DM partner right after the server
  answers that partner's `subscribe` with `subscribed` and before its own `subscribe`
  ([presence R3](presence.md)), and in reply to a `probe` from that partner, as
  `unavailable` from the user's bare JID when the user is offline. A probe from that
  partner to a full JID of the user MUST be answered with that `unavailable` whatever the
  user's status, a Rocket.Chat decision: a local user's presence to their partners comes
  from the bare JID, and the `/rocketchat` resource of a remote-room session ([ADR
  0009](../adr/0009-one-remote-muc-session-per-local-member.md)) sends presence only to
  its room, so no full JID of theirs is available to the partner. A probe from any other
  JID, or to a username that does not exist, MUST be answered with `<presence
  type='unsubscribed'/>` from the bare JID it was addressed to, and with nothing else. An
  `unavailable` or `unsubscribed` answer carries the probe's `id` when the probe has one,
  and no `id` otherwise. With presence off, no probe is answered ([presence
  R5](presence.md)). This requirement and the last sentence of R14 are presence behaviour,
  specified here until the code exists because they are wanted so that partners learn
  R14's caps: clients such as Gajim read them from the presence a new subscription or a
  probe brings (Q8). In the same PR as the code, [presence](presence.md) takes them over:
  presence R3, R4, R6 and its Out of scope entry "Answering probes" change, presence gains
  requirements that state this behaviour, and this requirement and the last sentence of
  R14 are struck through, pointing to them, so that tests cite presence (RFC 6121 §3.1.5,
  §4.3.2, §4.3.2.1, §8.5.1).

## Design

Decided in the plan.

## Out of scope

- `inactive` and `gone` as distinct states on the Rocket.Chat side; both clear the indicator
  in a DM, and in a room only `inactive` does (R3, R9).
  Neither is ever sent on behalf of a local user, and `active` goes without a body on their
  behalf only when R18 owes one after a message sent without a chat state: Rocket.Chat
  reports no focus or session-end signal to the server. A hosted room still reflects any
  state a remote occupant sends (R9).
- Recording or uploading activity (`user-recording`, `user-uploading`): no XEP-0085 state
  matches, and `composing` means typing in the message input (§2), so neither is sent
  (Q2).
- Explicit discovery of a partner's support before sending (XEP-0085 §4), reading a
  partner's entity capabilities, and stanza session negotiation (XEP-0155). The server
  relies on the implicit negotiation of §5.1 (R2, R8). It only publishes its own
  capabilities (R14, R15).
- Typing from clients that learn a contact's features only from entity caps, such as
  Gajim, while `XMPP_Server_Presence_Enabled` is off: no presence carries R14's caps, so
  those clients never send chat states to local users.
- Chat-state control per contact or per room, as Gajim offers: R13 is one preference per
  user.
- Telling apart users who are shown under the same name, a name or a username as the
  workspace shows users: the activity stream names a typing user only by that string. Two
  such users in a room share one indicator, so one's stop clears the other's typing, and a
  remote user shown under the viewer's own name is never shown typing to them, since the
  Rocket.Chat client drops its own. Local users with the same name already have these
  limits; telling them apart needs the stream to carry a user id, which is outside this
  package.
- `disco#items` on a local user's bare JID: XEP-0030 §8 asks for an empty result, and it
  stays `service-unavailable` under [service-discovery R8](service-discovery.md); no
  requirement here needs items.
- Entity caps on the presence local members send into rooms: R14 covers DM partners only,
  since chat states in rooms need no discovery (XEP-0085 §5.5).
- Threads (XEP-0085 §5.7): notifications carry no `<thread/>`. Typing in a thread of a DM
  is reported as typing in the DM, since the activity the server receives names no thread.

## Known defects

None; not implemented.

## Open questions

- **Q1** ~~Rooms: should a local member's typing be sent to hosted-room occupants and the
  remote room, and remote occupants' typing shown in the mirrored channel? Clients send chat
  states to rooms; rooms reflect them to every occupant, which in a large room is a lot of
  traffic. The standards leave it open: XEP-0085 §5.5 lets clients send them in rooms, and
  XEP-0045 §17.2 lets a room refuse them, so R7 is compliant. Openfire reflects body-less
  `groupchat` to every occupant without storing it in history, so remote Openfire rooms
  already send them to our sessions.~~ Both ways, as users of XMPP clients and of
  Rocket.Chat channels expect. Gajim sends chat states in rooms by default and shows who is
  typing in each room. R7, R9, R10 and R11 now say so.
- **Q2** ~~Should `user-recording` and `user-uploading` be sent as `composing`?~~ No.
  §2 defines `composing` as typing in the message input, and Gajim sends it only from its
  text input, never while uploading or recording. Out of scope says so.
- **Q3** ~~Rocket.Chat's typing event fires repeatedly while the user types; R1 needs the
  service to collapse that into one `<composing/>` until the state changes. Is the broker
  event already debounced enough?~~ No. The client renews `user-typing` about every
  5 seconds while the user types and sends an empty activity list on send, on clearing the
  composer and 15 seconds after the last keystroke; R1 now holds the service to collapsing
  repeats.
- **Q4** ~~Should `disco#info` on a local user's JID answer with
  `http://jabber.org/protocol/chatstates`, as XEP-0085 §4 expects of the entity that
  supports it? Today it is answered `service-unavailable`
  ([service-discovery R8](service-discovery.md)), and listing the feature on the server
  domain (R6) tells a client nothing about a contact. Without it, peers fall back to §5.1,
  which R2 and R8 cover.~~ Yes. Local users send presence from their bare JID, so
  the bare JID is the entity a peer queries. XEP-0030 §3.1 has the server answer for it,
  and §8 limits the answer to requesters entitled to the user's presence, which here means
  the DM partner. R6 now says so in place of listing the feature on the server domain,
  which Openfire does not do either.
- **Q5** ~~How long does an inbound `<composing/>` stay shown with no further chat state
  (R3)? XEP-0085 §5.3 forbids repeating it, while a Rocket.Chat client drops an indicator
  that is not renewed within 15 seconds, and a partner that goes offline never sends
  another state (§8). XEP-0085 §2 suggests `paused` after about 30 seconds.~~ 30 seconds,
  and an `unavailable` or `error` presence from the partner's bare JID clears it too, as
  Gajim does. Other presence does not: XEP-0085 §5.4 makes chat state orthogonal to the
  partner's presence, so a status change or one resource going offline leaves it. Their
  resources share one indicator that follows the state received last, as Gajim keeps one
  chat state per contact. A partner who types for longer without pausing disappears from
  view early; Gajim users see the same. R3 now says so.
- **Q6** ~~Rocket.Chat reports the same empty activity when the user sends the message and
  when they stop typing without sending, and the two can reach the server in either order.
  Should every stop send `<paused/>`, which puts a `paused` just before the `<active/>`
  message, or should the server wait a short window for a message before sending it?~~
  Wait. XEP-0085 §2 defines `paused` as having stopped composing, and lists
  sending a content message as a trigger for `active`, so a `paused` just before the message
  misstates what happened. R17 now holds `<paused/>` for 2 seconds, which covers the
  client's 500 ms debounce and the message save, and matches Gajim's delay before `active`.
- **Q7** ~~XEP-0085 §5.2 and §9 have the client let a user turn chat states off. Matrix
  federation has the admin setting `Federation_Service_EDU_Process_Typing`. Does XMPP need a
  setting (admin or per user), or does the client's existing behaviour suffice? The
  standard does not allow "no control": §5.2 says a client MUST let users choose whether to
  send chat states, and the server is the client here. Rocket.Chat has no per-user typing
  preference today. What is left is whether an admin setting is enough or each user needs
  one.~~ Both. A per-user preference meets §5.2, and an admin setting matches Matrix
  federation. Gajim goes further, with a control per contact and per room (Out of scope).
  R12 and R13 now say so.
- **Q8** ~~Clients such as Gajim learn a contact's features only from entity caps in their
  presence, and send chat states, `<active/>` included, only to contacts whose caps list
  them. Without caps, they never send any, and R8 then stops ours after the first
  message. Should the server publish caps for local users?~~ Yes. R14 and R15 add
  XEP-0115 for the server's own capabilities.
- **Q9** ~~R16 leaves a probe from a JID that is not a DM partner unanswered. RFC 6121 §4.3.2
  says the server SHOULD answer it, and a probe to an account that does not exist, with
  `<presence type='unsubscribed'/>` from the user's bare JID. That discloses nothing a
  non-partner's `subscribe` does not already get under [presence R3](presence.md). Should
  R16 answer `unsubscribed`, or keep the silence and say it is a Rocket.Chat decision?~~
  Answer `unsubscribed`, as Prosody does: a server probes only contacts its roster says it
  is subscribed to (§4.3.1), and acts on the answer only then (§3.2.3), so it clears a
  subscription left behind by a deleted DM and reaches no one else. R16 now says so.

## References

- XEP-0085 §2 (states), §4 (determining support), §5.1 (generation), §5.2 (support
  requirements, user control), §5.3 (repetition), §5.4 (context of usage), §5.5
  (groupchat), §5.6 (syntax), §5.8 (server handling), §8 (implementation notes), §9
  (letting users turn them off)
- XEP-0030 §3.1 (disco#info on a bare JID), §3.2 (info nodes), §7 (error conditions), §8
  (who may query a bare JID)
- XEP-0045 §7.4 (messages to all occupants), §7.14 (exiting a room), §17.2 (a room may
  refuse chat states)
- XEP-0115 §5.1 (verification string), §6.1 (caps in presence), §6.2 (disco#info on the
  caps node), §7 (advertising caps in disco#info), §9.1 (SHA-1 is mandatory)
- RFC 6121 §3.1.5 (current presence after approving a subscription), §4.3.2 (answering a
  probe), §4.3.2.1 (the `id` of a probe's answer), §8.5.1 (a probe to an account that does
  not exist)
- [ADR 0009](../adr/0009-one-remote-muc-session-per-local-member.md), [ADR 0010](../adr/0010-presence-subscriptions-auto-accepted-only-from-dm-partners.md) (DM partners are the
  requesters entitled to a user's presence), [ADR 0012](../adr/0012-core-state-is-ephemeral-and-rebuilt-from-the-database.md) (what R8 and R18 keep lasts only
  while the service runs), [ADR 0015](../adr/0015-remote-room-occupants-are-the-user-their-disclosed-jid-names.md)
- Root repo [ADR 0005](../../../../../docs/adr/0005-stream-fan-out-rides-the-service-broker.md): how `room.user-activity` reaches a service
