---
status: draft
standards: [XEP-0085, XEP-0030]
adrs: [0006]
code: []
tests: []
---

# Spec: Chat states

## Summary

A Rocket.Chat user sees when their XMPP contact is typing, and the XMPP contact sees when
the Rocket.Chat user is. XEP-0085 Chat State Notifications is the mechanism; Rocket.Chat
already has typing indicators on both the client and the server side.

## Motivation

Typing indicators are the most visible day-to-day signal after messages themselves, and
every XMPP client shows them. Rocket.Chat publishes a user's activity in a room as the
broker event `room.user-activity`, which the Matrix service already consumes, and renders
remote activity through the same stream clients listen to. The mapping costs little.

## Behaviour

**Direct messages**

- **R1** When a local user's activity in a room with role `dm` gains `user-typing`, a
  `<message type='chat'/>` without a body, whose only child is
  `<composing xmlns='http://jabber.org/protocol/chatstates'/>`, MUST be sent from their JID
  to `xmppFederation.with`. When the activity loses `user-typing` and that user sends no
  message with a body in that room within a short window, whose length the plan decides,
  `<paused/>` MUST be sent the same way. A message sent within the window carries
  `<active/>` (R2) and no `<paused/>` precedes it. The activity repeats while the user
  types; a state that has already been sent to that partner for that room MUST NOT be sent
  again until another state or a message with a body has been sent (XEP-0085 §2, §5.1,
  §5.3, §5.6.3).
- **R2** Every outbound `chat` message with a body ([direct-messages R5, R9](direct-messages.md))
  MUST carry `<active/>` and no other chat state, unless R8 has stopped chat states to that
  partner (XEP-0085 §5.1, §5.3, §5.6.2).
- **R3** An inbound `<message/>` of type `chat` or `normal` carrying `<composing/>`, from the
  bare JID that is `xmppFederation.with` of an existing DM room with the addressed local
  user, MUST show the sender as typing in that room, the same way a local user's typing is
  shown. The indicator MUST stay shown until the same partner sends any other chat state
  (`active`, `paused`, `inactive`, `gone`) or a message with a body, which clears it, or
  until a bound passes with no new chat state from them (Q5) (XEP-0085 §2; the display is
  a Rocket.Chat decision).
- **R4** Chat states MUST NOT be stored, neither as a message nor on one: a stanza carrying
  only a chat state is not a message ([direct-messages R3](direct-messages.md)), and the
  chat state on a message with a body is dropped when that message is stored (XEP-0085
  §5.8).
- **R5** A chat state addressed to a local user from a JID that is not the partner of an
  existing DM room with them, or to a username that does not exist, MUST be ignored: no DM
  room is created, no indicator is shown and no error is answered (a Rocket.Chat decision,
  matching [direct-messages R2](direct-messages.md)).
- **R6** A `disco#info` without a node on a local user's bare JID, from a JID whose bare JID
  is `xmppFederation.with` of an XMPP DM room with that user, MUST be answered by the
  server on the user's behalf with identity `account`/`registered` and the features
  `http://jabber.org/protocol/disco#info` and `http://jabber.org/protocol/chatstates`. The
  same query from any other JID, or on a username that does not exist, MUST be answered
  `service-unavailable`. The server domain's features stay those of
  [service-discovery R1](service-discovery.md); service-discovery R8 changes in the
  same PR as the code (XEP-0030 §3.1, §8; XEP-0085 §4).

**Rooms**

- **R7** Until Q1 is decided: a `groupchat` without a body sent to a hosted room MUST NOT be
  reflected to any occupant, and the reflection of a `groupchat` with a body
  ([hosted-muc R13](hosted-muc.md)) MUST NOT carry a chat state (XEP-0085 §5.8). A
  `groupchat` without a body from a remote room MUST NOT show an indicator in the mirrored
  channel, and no chat state is ever sent to a hosted room's occupants or to a remote room.
  A private message to an occupant, chat state or not, is refused as
  [hosted-muc R17](hosted-muc.md) says.

**Negotiation**

- **R8** When a remote partner sends a `chat` message with a body and no chat state to a
  local user, no further chat state, `<active/>` included, MUST be sent from that local user
  to that partner until the partner sends a message carrying a chat state again (XEP-0085
  §5.1).

## Design

Decided in the plan.

## Out of scope

- `inactive` and `gone` as distinct states on the Rocket.Chat side; both clear the indicator.
  Neither is ever sent, nor `active` without a body: Rocket.Chat reports no focus or
  session-end signal to the server.
- Recording or uploading activity (`user-recording`, `user-uploading`): no XEP-0085 state
  matches; they are sent as `composing` or not at all, per the open question.
- Explicit discovery of a partner's support before sending (XEP-0085 §4), entity
  capabilities (XEP-0115) and stanza session negotiation (XEP-0155). The server relies on
  the implicit negotiation of §5.1 (R2, R8).
- Threads (XEP-0085 §5.7): notifications carry no `<thread/>`. Typing in a thread of a DM
  is reported as typing in the DM, since the activity the server receives names no thread.

## Known defects

None; not implemented.

## Open questions

- **Q1** Rooms: should a local member's typing be sent to hosted-room occupants and the
  remote room, and remote occupants' typing shown in the mirrored channel? Clients send chat
  states to rooms; rooms reflect them to every occupant, which in a large room is a lot of
  traffic. The standards leave it open: XEP-0085 §5.5 lets clients send them in rooms, and
  XEP-0045 §17.2 lets a room refuse them, so R7 is compliant. Openfire reflects body-less
  `groupchat` to every occupant without storing it in history, so remote Openfire rooms
  already send them to our sessions.
- **Q2** Should `user-recording` and `user-uploading` be sent as `composing`?
- **Q3** Rocket.Chat's typing event fires repeatedly while the user types; R1 needs the
  service to collapse that into one `<composing/>` until the state changes. Is the broker
  event already debounced enough? Answered: no. The client renews `user-typing` about every
  5 seconds while the user types and sends an empty activity list on send, on clearing the
  composer and 15 seconds after the last keystroke; R1 now holds the service to collapsing
  repeats.
- **Q4** Should `disco#info` on a local user's JID answer with
  `http://jabber.org/protocol/chatstates`, as XEP-0085 §4 expects of the entity that
  supports it? Today it is answered `service-unavailable`
  ([service-discovery R8](service-discovery.md)), and listing the feature on the server
  domain (R6) tells a client nothing about a contact. Without it, peers fall back to §5.1,
  which R2 and R8 cover. Answered: yes. Local users send presence from their bare JID, so
  the bare JID is the entity a peer queries. XEP-0030 §3.1 has the server answer for it,
  and §8 limits the answer to requesters entitled to the user's presence, which here means
  the DM partner. R6 now says so in place of listing the feature on the server domain,
  which Openfire does not do either.
- **Q5** How long does an inbound `<composing/>` stay shown with no further chat state (R3)?
  XEP-0085 §5.3 forbids repeating it, while a Rocket.Chat client drops an indicator that is
  not renewed within 15 seconds, and a partner that goes offline never sends another state
  (§8). XEP-0085 §2 suggests `paused` after about 30 seconds.
- **Q6** Rocket.Chat reports the same empty activity when the user sends the message and
  when they stop typing without sending, and the two can reach the server in either order.
  Should every stop send `<paused/>`, which puts a `paused` just before the `<active/>`
  message, or should the server wait a short window for a message before sending it?
  Answered: wait. XEP-0085 §2 defines `paused` as having stopped composing, and lists
  sending a content message as a trigger for `active`, so a `paused` just before the message
  misstates what happened. R1 now holds `<paused/>` for a window the plan sizes.
- **Q7** XEP-0085 §5.2 and §9 have the client let a user turn chat states off. Matrix
  federation has the admin setting `Federation_Service_EDU_Process_Typing`. Does XMPP need a
  setting (admin or per user), or does the client's existing behaviour suffice? The
  standard does not allow "no control": §5.2 says a client MUST let users choose whether to
  send chat states, and the server is the client here. Rocket.Chat has no per-user typing
  preference today. What is left is whether an admin setting is enough or each user needs
  one.

## References

- XEP-0085 §2 (states), §4 (determining support), §5.1 (generation), §5.3 (repetition),
  §5.5 (groupchat), §5.6 (syntax), §5.8 (server handling)
- XEP-0030 §3.1 (disco#info on a bare JID), §8 (who may query a bare JID)
- XEP-0045 §17.2 (a room may refuse chat states)
- Root repo [ADR 0005](../../../../../docs/adr/0005-stream-fan-out-rides-the-service-broker.md): how `room.user-activity` reaches a service
