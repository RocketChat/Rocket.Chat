---
status: implemented
standards: [XEP-0085, XEP-0030, XEP-0045, XEP-0115]
adrs: [0006, 0009, 0010, 0012, 0015, 0018]
code:
  [
    src/xml/chatStates.ts,
    src/xml/caps.ts,
    src/handlers/parse.ts,
    src/chatstates/OutboundChatStates.ts,
    src/router/StanzaRouter.ts,
    src/iq/disco.ts,
    src/muc/stanzas.ts,
    src/muc/MucRoom.ts,
    src/muc/MucService.ts,
    src/muc/RemoteMucSession.ts,
    src/XMPPServer.ts,
    src/config.ts,
    src/service/configuration.ts,
    src/service/XMPPServerService.ts,
    src/service/helpers/typingIndicators.ts,
    src/service/helpers/activityDisplayName.ts,
    apps/meteor/server/settings/federation-service.ts,
  ]
tests:
  [
    src/xml/chatStates.spec.ts,
    src/xml/caps.spec.ts,
    src/handlers/parse.spec.ts,
    src/chatstates/OutboundChatStates.spec.ts,
    src/router/StanzaRouter.spec.ts,
    src/iq/disco.spec.ts,
    src/muc/stanzas.spec.ts,
    src/muc/MucRoom.spec.ts,
    src/muc/MucService.spec.ts,
    src/muc/RemoteMucSession.spec.ts,
    src/XMPPServer.spec.ts,
    src/service/helpers/typingIndicators.spec.ts,
    src/service/helpers/activityDisplayName.spec.ts,
    tests/integration/chat-states.spec.ts,
    tests/integration/routing.spec.ts,
    tests/end-to-end/chat-states.spec.ts,
  ]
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
that client reports, plus the `<paused/>` that ends a `<composing/>` already sent when that
client goes silent or the admin turns chat states off (R18). It never makes up a
`<composing/>` or an `<active/>`: XEP-0085 §5.8 forbids servers to generate chat states,
and here the server stands in for the user's client.

This spec predates the intent stage, so no intent produced it.

## Behaviour

**Direct messages**

- **R1** Unless R8 has stopped chat states to that partner, each time a local user's
  activity in a room with role `dm` is reported with `user-typing`, including the repeats
  the client sends while the user types, a `<message type='chat'/>` without a body, whose
  only child is `<composing xmlns='http://jabber.org/protocol/chatstates'/>`, MUST be sent
  from their JID to `xmppFederation.with`, except when `<composing/>` is already the last
  state sent (R17) to that partner for that room (the once-per-change rule). This holds
  before the partner's support is known too, in a new DM or after a restart (R8): a
  standalone `<composing/>` then goes out before any message, and a partner that does not
  support chat states ignores it. That departs from the SHOULD of XEP-0085 §5.1 that what
  goes out before a reply carry `<active/>`, as Gajim also does: it sends a standalone
  `<composing/>` whatever the contact's caps, and puts `<active/>` on a message only to a
  contact whose caps list chat states. It is a Rocket.Chat decision, so that the partner
  sees the user type their first message (XEP-0085 §2, §5.1, §5.3, §5.6).
- **R16** When a local user's activity in a room with role `dm` is reported without
  `user-typing` while `<composing/>` is the last state sent (R17) to that partner for that
  room, `<paused/>` MUST be sent the way R1 sends `<composing/>`, unless R8 has stopped chat
  states to that partner. It goes out at once. When the user stopped because they sent a
  message, the stop and the message reach the server in either order: a message that arrives
  first carries `<active/>` (R2), so the stop that follows sends nothing, since `<active/>`
  is then the last state sent; a stop that arrives first sends a `<paused/>` just before the
  message, which is accepted (XEP-0085 §2, §5.3).
- **R17** The last state sent from a local user to a partner for a room is the last chat
  state that went out from that user to them for that room, standalone or on a message with
  a body. In a room (R7, R11), it is kept for each member and room instead, whoever the
  occupants are, and is recorded even when a hosted room has no remote occupant to send it
  to: an occupant who joins while a member types learns of it at that member's next change.
  It is discarded by an R8 stop, by a restart (R8), by R12's setting being turned off or
  on, by a member leaving a hosted room or being removed from it, whose `unavailable`
  ends their `<composing/>` for the occupants (R18), and by a member's session in a remote
  room ending, when they leave the room, whose `unavailable` the room relays to its
  occupants the same way, or when their join fails ([remote-muc R3, R5](remote-muc.md)):
  after any of them, the next report of `user-typing` that may be sent sends `<composing/>`.
  A partner may then keep a `<composing/>` sent before. After a restart they
  keep it until the user's next message, or until the user's next typing, whose
  `<composing/>` R16 or R18 then ends; after a change of the setting, R18 ends it. After an
  R8 stop, as when a partner stops us from one client while another shows the indicator,
  nothing more is sent to them while the stop lasts, so they keep it until their client
  clears it, on the user's next message, which carries no chat state, or by its own expiry.
  A `<composing/>` sent after any of them may follow the earlier one with no state between,
  which §5.3 forbids. All of this is accepted. A standalone chat state MUST NOT be sent when
  it is the last state sent (XEP-0085 §5.3, §5.6).
- **R18** When `<composing/>` is the last state sent (R17) from a local user for a room, and
  15 seconds pass with no report of `user-typing` from that user in that room, `<paused/>`
  MUST be sent the way R16 sends it, in rooms as R7 sends it. This ends the `<composing/>`
  of a user whose client disappears without reporting a stop. It also ends a `<composing/>`
  sent before R12's setting is turned off: that wait is the one thing a change of the
  setting leaves running, and it keeps running if the setting is turned back on before it
  ends. A report received while the setting is off renews nothing; once the setting is back
  on, a report of `user-typing` sends `<composing/>` (R1) and starts the wait again, and any
  other chat state that goes out from that user for that room ends the wait with no
  `<paused/>`. So within 15 seconds of the turn-off either the `<paused/>` goes out or the
  user's own chat states have resumed, and no partner is left on a `<composing/>`. Under an
  R8 stop nothing is sent and the wait ends. In a hosted room the wait ends with no
  `<paused/>` when the member leaves the room or is removed from it, since their
  `unavailable` ([hosted-muc R10](hosted-muc.md)) already ends it for the occupants. A
  restart loses the wait along with the last state sent (R8), and the partner then keeps the
  indicator until the user's next message or typing (R17), which is accepted (XEP-0085 §2,
  §5.3; the 15 seconds are a Rocket.Chat decision, matching the expiry of Rocket.Chat's own
  typing indicator).
- **R2** Every outbound `chat` message with a body ([direct-messages R5, R9](direct-messages.md))
  MUST carry `<active/>` and no other chat state, unless R8 has stopped chat states to that
  partner. direct-messages R5 and its Out of scope entry on chat states, and
  [message-corrections R1](message-corrections.md), change in the same PR as the code
  (XEP-0085 §5.1, §5.3, §5.6).
- **R3** An inbound `<message/>` of type `chat` or `normal` carrying `<composing/>`, with or
  without a body, from a JID whose bare JID is `xmppFederation.with` of an existing DM room
  with the addressed local user, MUST show the sender as typing in that room, the same way a
  local user's typing is shown, and keep showing them until the indicator is cleared, past
  the client's own expiry if need be. The partner's resources share one indicator, which
  follows the chat state received last from any of them. The indicator MUST be cleared when
  the partner, from any resource, sends any other chat state (`active`, `paused`,
  `inactive`, `gone`) or a message with a body and no chat state; when an `unavailable` or
  `error` presence comes from the partner's bare JID while presence is enabled ([presence
  R5](presence.md)); and when 30 seconds pass with no new chat state from them. Any other
  presence, a resource going `unavailable` included, leaves it as it is, even when [presence
  R2](presence.md) shows the partner offline on that stanza: a partner whose only client
  disconnects is shown offline and typing for up to 30 seconds, since presence R2 does not
  tell resources apart and following it would clear typing while another of their devices is
  in use. A stanza carrying more than one chat state, which §5.6 forbids, MUST be treated as
  carrying none (XEP-0085 §2, §5.3, §5.4, §5.6, §8; the display is a Rocket.Chat decision,
  matching Gajim, which keeps one chat state per contact).
- **R4** Chat states MUST NOT be stored, neither as a message nor on one: a stanza carrying
  only a chat state is not a message ([direct-messages R3](direct-messages.md)), and the
  chat state on a message with a body is dropped when that message is stored (XEP-0085
  §5.8 for a stanza carrying only a chat state; dropping it from a stored message is a
  Rocket.Chat decision).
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
  `urn:xmpp:ping` ([ping](ping.md)), `urn:xmpp:message-correct:0`
  ([message-corrections](message-corrections.md)) and
  `jabber:x:conference` ([remote-muc](remote-muc.md)), each of which gains a requirement
  naming its feature in the same PR as the code. The same query from any other JID, or on a
  username that does not exist, MUST be answered `service-unavailable`. A server that asks
  from its own domain on its users' behalf, as Openfire does for entity caps (R14), is such
  a JID: it learns none of the user's features and may ask again at each presence, which is
  accepted, since chat states are negotiated in the messages themselves (XEP-0085 §5.1; a
  Rocket.Chat decision). The server domain's
  features stay those of [service-discovery R1](service-discovery.md); service-discovery R8
  and its Out of scope entry on XEP-0115 change in the same PR as the code (XEP-0030 §3.1,
  §8; XEP-0085 §4; XEP-0115 §7).

**Rooms**

- **R7** When a local member's activity in a room with role `host-muc` is reported with
  `user-typing` or without it, the chat state R1 or R16 would send MUST be sent instead as a
  `groupchat` without a body, from `<room>/<username>` to every remote occupant, under the
  same once-per-change rule. R8 does not apply in rooms (R11). In a room with role
  `remote-muc` it MUST be sent to the remote room from the member's session, and MUST NOT be
  sent for a member without a session ([remote-muc](remote-muc.md), [ADR
  0009](../adr/0009-one-remote-muc-session-per-local-member.md)). A private message to an
  occupant, chat state or not, is still refused as [hosted-muc R17](hosted-muc.md) says
  (XEP-0085 §5.5; XEP-0045 §7.4, §7.5).
- **R9** A `groupchat` without a body, from a current occupant of a hosted room and carrying
  a chat state, MUST be reflected to every remote occupant under the occupant's nick, with
  its original id when it has one and the sender included, as [hosted-muc
  R13](hosted-muc.md) does for a message with a body. One from a JID that is not a current
  occupant MUST be reflected to no one, show nothing and be answered with no error, as the
  room treats any message from a non-occupant today, though XEP-0045 §7.4 says it SHOULD be
  answered `not-acceptable`. A `groupchat` from a current occupant, with or without a body,
  MUST show or clear typing for the occupant's user in the Rocket.Chat room as R3 says for a
  DM partner, except that `gone` does not change the indicator, and the occupant leaving the
  room clears it, since their `unavailable` comes from their occupant JID, not a bare JID
  (XEP-0045 §7.4, §7.14, §17.2; XEP-0085 §5.5).
- **R10** A `groupchat` from a remote room, with or without a body, from a nick that none of
  our members' sessions in that room holds, MUST show or clear typing in the mirrored
  channel for the user that remote-muc R6 resolves for that nick, as R9 says. A chat state
  the room reflects from one of our members' nicks MUST be ignored, since that member's
  typing is already shown locally. An occupant the session tracks ([remote-muc
  R11](remote-muc.md)) who has no user record yet is shown as the record remote-muc R6 would
  create for them would be: under their nick, or under that record's username where the
  workspace shows usernames. No record is created for it. Their indicator is cleared under
  the name it was shown with, even when their first message has created the record in
  between. When several members' sessions receive copies of the same states, the indicator
  follows the latest copy received for that occupant in that room, whichever session
  received it, and a copy of the state already shown changes nothing ([ADR
  0015](../adr/0015-remote-room-occupants-are-the-user-their-disclosed-jid-names.md);
  XEP-0085 §5.5).
- **R11** A message with a body that a local member sends to a hosted room's remote occupants
  ([hosted-muc R14](hosted-muc.md)) or to a remote room MUST carry `<active/>`. The
  reflection of a remote occupant's message with a body ([hosted-muc R13](hosted-muc.md))
  MUST carry the chat state the occupant put on it, if any. R8 does not apply in rooms.
  hosted-muc R13 and R14, [remote-muc R8](remote-muc.md) and
  [message-corrections R1](message-corrections.md) change in the same PR as the code
  (XEP-0085 §5.3, §5.5; XEP-0045 §17.2).

**Negotiation**

- **R8** When a remote partner replies to a local user with a `chat` or `normal` message
  with a body and no chat state, a chat state, `<active/>` included, MUST NOT be sent from
  that local user to that partner until the partner sends a `<message/>` carrying a chat
  state again, with or without a body. The partner's message is a reply when a chat state
  has been sent from that local user to that partner since their chat session began or since
  chat states last stopped to them, whichever is later; a message without a chat state that
  is not a reply changes nothing. A stop and the last state sent (R17) last only while the
  service runs and R12's setting stays as it is ([ADR
  0012](../adr/0012-core-state-is-ephemeral-and-rebuilt-from-the-database.md)): after a
  restart, and after that setting is turned off or on (R12), each partner is treated as a
  new chat session: the next message sent while the setting is on carries `<active/>`, and a
  reply without a chat state stops them again (XEP-0085 §5.1).

**Settings**

- **R12** An admin setting, `XMPP_Server_Chat_States_Enabled`, on by default, MUST turn chat
  states on and off for the workspace. It takes precedence over every other requirement in
  this spec but R18. While it is off, no chat state is sent for any user, a hosted room's
  reflections (R9, R11) included, except the `<paused/>` R18 sends to end a `<composing/>`
  that went out before; an inbound chat state shows no indicator, no stop is recorded, and
  `http://jabber.org/protocol/chatstates` is left out of the answers of R6 and R14 and out
  of the features R13 hashes. Turning it off MUST clear at once the indicators R3, R9 and
  R10 show. A `<composing/>` that a hosted room reflected from a remote occupant before the
  turn-off is not ended for the other remote occupants, who keep it until that occupant's
  next message or their client's own expiry; that is accepted. Turning it off or on discards
  every stop under R8 and every last state sent (R17), as a restart does (R8); only the R18
  wait of a `<composing/>` already sent outlives a turn-off, and a turn-on that follows it.
  Once it is back on, each partner is a new chat session and a user still typing sends
  `<composing/>` at the next report. The setting is not expected to change often, so nothing
  else is kept across a change. It is the only control: no local user can turn chat states
  off for themselves alone, which departs from the MUST of XEP-0085 §5.2 and §9 that a
  client let its user do so (XEP-0085 §2, §4, §5.2, §9; a Rocket.Chat decision, as Matrix
  federation's `Federation_Service_EDU_Process_Typing`).
- **R19** When the server stops, because XMPP is turned off or the license loses
  `federation` ([configuration-and-lifecycle R2](configuration-and-lifecycle.md)), a change
  of the listener settings restarts it (configuration-and-lifecycle R6), or the service
  stops (configuration-and-lifecycle R8), every indicator R3, R9 and R10 show MUST be
  cleared at once, as turning R12's setting off clears them. After a restart, an indicator
  comes back only with that partner's or occupant's next chat state. A service that exits
  without stopping, as in a crash, clears nothing, and the Rocket.Chat client's own expiry
  ends each indicator within 15 seconds (a Rocket.Chat decision).

**Capabilities**

- **R13** Every presence a local user sends to a DM partner ([presence R1](presence.md))
  MUST carry `<c xmlns='http://jabber.org/protocol/caps' hash='sha-1' node='<node>'
  ver='<ver>'/>`, where `<node>` is `https://rocket.chat` on every workspace, since it names
  the software, and `<ver>` is generated by the method of XEP-0115 §5.1 from the identity
  and features R6 answers. When R12's setting changes those features while presence is
  enabled ([presence R5](presence.md)), the current presence of every local user whose
  status presence R1 sends as available, carrying the new `<ver>`, MUST be sent to each of
  their DM partners. ~~When presence is turned back on, the current presence of every local
  user, `unavailable` included, MUST be sent to each of their DM partners, so that no
  partner keeps a `<ver>` or an availability from before; R15 says why this presence
  behaviour is specified here.~~ Moved to [presence R9](presence.md). presence R1 and R5
  change in the same PR as the code (XEP-0115 §5.1, §6.1, §9.1).
- **R14** A `disco#info` with node `<node>#<ver>`, carrying the current `<ver>`, on a local
  user's bare JID MUST be answered to the requesters R6 answers with the same identity and
  features, echoing the node. Any other node from those requesters MUST be answered
  `item-not-found`, and every other requester `service-unavailable`, as in R6. A
  `disco#info` to a full JID of a local user, with or without a node, from any requester,
  MUST be answered `service-unavailable`, as [service-discovery R8](service-discovery.md)
  answers it today: R13's caps go out from the bare JID (XEP-0115 §6.2; XEP-0030 §3.1,
  §3.2, §7, §8).
- **R15** ~~While presence is enabled ([presence R5](presence.md)), a local user's current
  presence, carrying R13's caps, MUST be sent to a DM partner right after the server
  answers that partner's `subscribe` with `subscribed` and before its own `subscribe`
  ([presence R3](presence.md)), and in reply to a `probe` from that partner, as
  `unavailable` from the user's bare JID when the user is offline. A probe from that
  partner to a full JID of the user MUST be answered with that `unavailable` whatever the
  user's status, a Rocket.Chat decision: a local user's presence to their partners comes
  from the bare JID, and the `/rocketchat` resource of a remote-room session ([ADR
  0009](../adr/0009-one-remote-muc-session-per-local-member.md)) sends presence only to
  its room, so no full JID of theirs is available to the partner. A probe from any other
  JID, or to a username that does not exist, MUST be answered with `<presence
  type='unsubscribed'/>` from the bare JID of the address it was sent to, and with nothing
  else. An `unavailable` or `unsubscribed` answer carries the probe's `id` when the probe
  has one, and no `id` otherwise. With presence off, a probe MUST NOT be answered ([presence
  R5](presence.md)). This requirement and R13's sentence on turning presence back on are
  presence behaviour, specified here until the code exists because they are wanted so
  that partners learn R13's caps: clients such as Gajim read them from the presence a new
  subscription or a probe brings (Q8). In the same PR as the code, [presence](presence.md)
  takes them over: presence R3, R4, R6 and its Out of scope entry "Answering probes"
  change, presence gains requirements that state this behaviour, and this requirement and
  that sentence of R13 are struck through, pointing to them, so that tests cite presence.
  That PR also adds an ADR that supersedes
  [ADR 0010](../adr/0010-presence-subscriptions-auto-accepted-only-from-dm-partners.md),
  keeping its decision: its consequence that probes are not answered no longer holds
  (RFC 6121 §3.1.5, §4.3.2, §4.3.2.1, §8.5.1).~~ Moved to [presence R7 and
  R8](presence.md), with [ADR 0018](../adr/0018-presence-probes-are-answered-for-dm-partners.md).

## Design

What goes out on a local user's behalf is decided in the protocol core; what Rocket.Chat
shows of a remote user's typing is decided in the service.

`OutboundChatStates` (`src/chatstates/`) holds every rule on outbound chat states: the last
state sent and the once-per-change rule (R1, R16, R17), the stops of R8, the wait of R18 and
the setting (R12). It is pure, keyed by bare JIDs per DM partner or per member and room,
sends nothing itself but R18's `<paused/>`, and takes its clock from its caller, so its tests
drive the wait. `XMPPServer` owns the one instance together with the chat-states flag, which
`setChatStatesEnabled()` changes at runtime, and cancels its waits on `stop()`.
`reportActivity()` takes a report of a local user's activity in a DM, a hosted room or a
remote room: for a DM the facade sends what the state machine decides, in a hosted room
`MucRoom` sends it from the member's nick to every remote occupant, and in a remote room the
member's `RemoteMucSession` sends it, so a member without a session sends nothing (R7). The
same three put `<active/>` on a message with a body (R2, R11), and the room and the session
end a member's chat session there when they leave (R17, R18). The router tells the state
machine of every inbound `chat` or `normal` message before emitting it, since any of them may
stop or resume chat states to its sender (R8).

`src/xml/chatStates.ts` reads the chat state a stanza carries, and none when it carries more
than one (R3). A chat state alone gets an event of its own, `message.chatState`,
`muc.chatStateReceived` or `muc.remoteChatState`, never a message event (R4); one on a
message with a body rides on that message's event. `MucRoom` reflects a current occupant's
chat state to every remote occupant, alone or on their message, and none while chat states
are off (R9, R11, R12). The facade drops a chat state that a remote room reflects from the
nick of any of our members' sessions (R10).

`src/xml/caps.ts` holds a local user's identity and features and computes R13's `<ver>`
from them. `src/iq/disco.ts` answers `disco#info` on a user's bare JID (R6, R14) only when
the `authorizeUserDisco` delegate allows the requester: only the database knows a user's DM
partners, so the core asks the service, as it asks `authorizeMucJoin` about joins. With no
delegate, in decode-only mode, every user `disco#info` is answered `service-unavailable` and
presence carries no `<c/>`, so no peer is pointed at a node it cannot read. The answer and
the caps on presence read the chat-states flag each time, so turning R12's setting off or on
changes the features and `<ver>` at once.

`XMPPServerService` turns the broker event `room.user-activity` into `reportActivity()` for
a room whose `xmppFederation.role` is `dm`, `host-muc` or `remote-muc`. Any other room costs
one read, and the handler is counted with the inbound ones in `/stats` and `/metrics`. The
service implements `authorizeUserDisco` as "the user has an XMPP DM with the requester".
Inbound chat states go to `TypingIndicators` (`src/service/helpers/typingIndicators.ts`),
which keeps one indicator per remote user and conversation and shows it through the
`user.activity` broadcast the Matrix service also uses. It renews the indicator before the
client's own expiry and clears it on any other chat state, on a message with a body and no
chat state, or after 30 seconds without a new one (R3, R9, R10). Whether the sender may be shown, and under
which name (`src/service/helpers/activityDisplayName.ts`, which also names an occupant with
no record as remote-muc R6 would), is read only when an indicator is to appear, and for a DM
before the message can create the room (R5). The service clears indicators on the presence
R3 names, when an occupant leaves, when the setting is turned off and whenever the server
stops (R12, R19). `applyConfiguration` gives the setting to the core whether or not the
listener restarts, and keeps it out of the listener's fingerprint. With presence enabled, a
change of the setting sends every available user's presence again with the new `<ver>`
(R13), through the same path as [presence R9](presence.md).

## Out of scope

- `inactive` and `gone` as distinct states on the Rocket.Chat side; both clear the indicator
  in a DM, and in a room only `inactive` does (R3, R9).
  Neither is ever sent on behalf of a local user, and `active` never goes without a body
  on their behalf: Rocket.Chat reports no focus or session-end signal to the server. A
  hosted room still reflects any state a remote occupant sends (R9).
- Recording or uploading activity (`user-recording`, `user-uploading`): no XEP-0085 state
  matches, and `composing` means typing in the message input (§2), so neither is sent
  (Q2).
- Explicit discovery of a partner's support before sending (XEP-0085 §4), reading a
  partner's entity capabilities, and stanza session negotiation (XEP-0155). The server
  relies on the implicit negotiation of §5.1 (R2, R8). It only publishes its own
  capabilities (R13, R14).
- Typing from Gajim while `XMPP_Server_Presence_Enabled` is off: Gajim sends a standalone
  chat state only to a contact it is subscribed to and sees available, which no local user
  then is, and without R13's caps it puts no `<active/>` on its messages, so they stop ours
  to it under R8.
- Partners whose messages often carry no chat state. Conversations puts `<active/>` on a
  message only when its own state changes, so a message sent without typing first, such
  as an attachment or a second message right after the first, carries none and stops ours
  to that partner under R8 until their next chat state. XEP-0085 §5.1 requires the stop,
  and §5.3 says every content message SHOULD carry `<active/>`.
- Undoing a chat state the server refused to send. A state refused on our side, for a
  denied domain, a full outbound queue or a connection that keeps failing, still counts as
  the last state sent (R17), which therefore means handed to the server-to-server link, not
  delivered: there is no XEP-0198. A `<composing/>` delivered earlier can then stay shown
  until the partner's client clears it, which Gajim does after 30 s and Conversations does
  not, and a refused `<active/>` on a message counts as sent for R8. XEP-0085 §8 leaves a
  state that is never followed to the receiver, and neither Gajim nor Conversations undoes
  one.
- Chat-state control per user, or per contact or per room as Gajim offers: R12's workspace
  setting is the only control. XEP-0085 §5.2 and §9 say a client MUST let its user turn
  chat states off, and the server is the client here; Rocket.Chat has no such preference
  for its own typing indicator either.
- Telling apart users who are shown under the same name, a name or a username as the
  workspace shows users: the activity stream names a typing user only by that string. Two
  such users in a room share one indicator, so one's stop clears the other's typing, and a
  remote user shown under the viewer's own name is never shown typing to them, since the
  Rocket.Chat client drops its own. Local users with the same name already have these
  limits; telling them apart needs the stream to carry a user id, which is outside this
  package.
- `disco#items` on a local user's bare JID: XEP-0030 §8 says the server MUST answer with
  an empty result to a requester who may not see the user's presence or for an account
  that does not exist, and §4.1 that it SHOULD list the items otherwise. It stays
  `service-unavailable` under [service-discovery R8](service-discovery.md); no requirement
  here needs items.
- Entity caps on the presence local members send into rooms: R13 covers DM partners only,
  since chat states in rooms need no discovery (XEP-0085 §5.5).
- The server's own entity caps as a stream feature (XEP-0115 §6.3), and caps optimization
  (§8.4), which strips repeated caps from the presence a server relays to its connected
  clients. Both are optional, and the server has no client connections.
- Acting on an error a DM partner's server returns for a chat state, such as the
  `service-unavailable` RFC 6121 §8.5.2.2.1 allows for a `chat` message to a user with no
  available resource. The error is ignored: R3 reads only `chat` and `normal` messages, and
  whether an error reaches the sender is [direct-messages Q1](direct-messages.md).
- Describing what a hosted room relays at the `http://jabber.org/protocol/muc#traffic`
  disco node, which XEP-0045 §18.1 says a service that prohibits a namespace SHOULD do:
  with R12 off a hosted room relays no chat state, and nothing announces it.
- Acting on a remote room's refusal of a chat state. A room may disallow them (XEP-0045
  §17.2), and a moderated one answers `forbidden` to a member without voice, as Openfire
  does. The error is ignored and that member's chat states keep going out under R7:
  stopping would need the member's role in the remote room, which
  [remote-muc](remote-muc.md) does not track.
- Threads (XEP-0085 §5.7): notifications carry no `<thread/>`. Typing in a thread of a DM
  or of a room is reported as typing in the DM or the room, since the activity the server
  receives names no thread.
- Telling a local user's clients apart: the activity names no session. One client's stop
  can send `<paused/>` while another still types, until that one's next report sends
  `<composing/>` again; the same holds for a thread and the main composer of one room.

## Known defects

R13's resend of presence has two, recorded with the resend in the presence spec:
[presence D4](presence.md#d4-a-presence-resend-drops-the-partners-beyond-the-outbound-queue)
and [presence D5](presence.md#d5-a-presence-read-before-a-status-change-can-be-sent-after-it).
R7, R10 and R18 in remote rooms share
[remote-muc D3](remote-muc.md#d3-a-member-the-room-removes-keeps-speaking-in-it): a member
the room removed keeps sending chat states to it, and their nick hides the typing of a
remote occupant who takes it.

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
  composer and 15 seconds after its last report; R1 now holds the service to collapsing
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
  message, or should the server wait a short window for a message before sending it?~~ Every
  stop sends it, as soon as the stop is reported. A `<paused/>` that lands just before the
  message is accepted: the partner's client clears the indicator either way and then shows
  the message. R16 now says so.
- **Q7** ~~XEP-0085 §5.2 and §9 have the client let a user turn chat states off. Matrix
  federation has the admin setting `Federation_Service_EDU_Process_Typing`. Does XMPP need a
  setting (admin or per user), or does the client's existing behaviour suffice? The
  standard does not allow "no control": §5.2 says a client MUST let users choose whether to
  send chat states, and the server is the client here. Rocket.Chat has no per-user typing
  preference today. What is left is whether an admin setting is enough or each user needs
  one.~~ An admin setting only, matching Matrix federation. No per-user preference: that
  departs from the MUST of §5.2 and §9, as R12 and Out of scope say. Gajim goes further
  still, with a control per contact and per room.
- **Q8** ~~Clients such as Gajim learn a contact's features only from entity caps in their
  presence, and send chat states, `<active/>` included, only to contacts whose caps list
  them. Without caps, they never send any, and R8 then stops ours after the first
  message. Should the server publish caps for local users?~~ Yes. R13 and R14 add
  XEP-0115 for the server's own capabilities. Gajim reads caps only to put `<active/>` on
  its messages; its standalone states depend on subscription and availability (R1).
- **Q9** ~~R15 leaves a probe from a JID that is not a DM partner unanswered. RFC 6121 §4.3.2
  says the server SHOULD answer it, and a probe to an account that does not exist, with
  `<presence type='unsubscribed'/>` from the user's bare JID. That discloses nothing a
  non-partner's `subscribe` does not already get under [presence R3](presence.md). Should
  R15 answer `unsubscribed`, or keep the silence and say it is a Rocket.Chat decision?~~
  Answer `unsubscribed`, as Prosody does: a server probes only contacts its roster says it
  is subscribed to (§4.3.1), and acts on the answer only then (§3.2.3), so it clears a
  subscription left behind by a deleted DM and reaches no one else. R15 now says so.
- **Q10** ~~Nothing ends an outbound `<composing/>` when the local user's client disappears
  without reporting a stop, or when R12 is turned off while they type. Should it
  expire?~~ Yes, 15 seconds after the last `user-typing` report, as Rocket.Chat's own
  indicator does, and whatever R12 says by then. Rocket.Chat runs that expiry in
  each receiving client and the server emits nothing for it, so the service keeps the same
  time itself. A restart in the middle is accepted. R18 now says so.
- **Q11** ~~Openfire sends the caps `disco#info` from its own server domain, not from the
  user who received the presence, so R6 and R14 refuse it; it caches nothing and asks again
  at each presence carrying the same `<ver>`. Should R6 also answer the server of a DM
  partner?~~ No. A peer's clients learn chat state support from the messages themselves
  (XEP-0085 §5.1), so the refusal breaks nothing, and the answers stay limited to the DM
  partner. R6 now says so.
- **Q12** ~~When the server stops, the indicators the service shows stay until R3's
  30 seconds pass. Should stopping clear them at once?~~ Yes, as turning R12's setting off
  does: a server that cannot receive a partner's next chat state should not keep showing
  their last one. R19 now says so.

## References

- XEP-0085 §2 (states), §4 (determining support), §5.1 (generation), §5.2 (support
  requirements, user control), §5.3 (repetition), §5.4 (context of usage), §5.5 (groupchat),
  §5.6 (syntax), §5.7 (threads), §5.8 (server handling), §8 (implementation notes), §9
  (letting users turn them off)
- XEP-0030 §3.1 (disco#info on a bare JID), §3.2 (info nodes), §4.1 (disco#items), §7
  (error conditions), §8 (who may query a bare JID)
- XEP-0045 §7.4 (messages to all occupants), §7.5 (private messages), §7.14 (exiting a
  room), §17.2 (a room may refuse chat states), §18.1 (describing the traffic a room
  allows)
- XEP-0115 §5.1 (verification string), §6.1 (caps in presence), §6.2 (disco#info on the
  caps node), §6.3 (stream feature), §7 (advertising caps in disco#info), §8.4 (caps
  optimization), §9.1 (SHA-1 is mandatory)
- RFC 6121 §3.1.5 (current presence after approving a subscription), §3.2.3 (an inbound
  subscription cancellation), §4.3.1 (when a server probes), §4.3.2 (answering a probe),
  §4.3.2.1 (the `id` of a probe's answer), §8.5.1 (a probe to an account that does not
  exist), §8.5.2.2.1 (a message to a user with no available resource)
- [ADR 0006](../adr/0006-remote-users-are-local-users-keyed-by-bare-jid.md) (the
  `xmppFederation` stamp that gives a room its role and a DM its partner),
  [ADR 0009](../adr/0009-one-remote-muc-session-per-local-member.md), [ADR 0010](../adr/0010-presence-subscriptions-auto-accepted-only-from-dm-partners.md), superseded by
  [ADR 0018](../adr/0018-presence-probes-are-answered-for-dm-partners.md) (DM partners are the
  requesters entitled to a user's presence), [ADR 0012](../adr/0012-core-state-is-ephemeral-and-rebuilt-from-the-database.md) (what R8 and R17 keep lasts only
  while the service runs), [ADR 0015](../adr/0015-remote-room-occupants-are-the-user-their-disclosed-jid-names.md)
- Root repo [ADR 0005](../../../../../docs/adr/0005-stream-fan-out-rides-the-service-broker.md): how `room.user-activity` reaches a service
