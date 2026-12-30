# Plan: Chat states (from specs/chat-states.md, 2026-12-10)

Status: done.

The outbound rules (R1, R16, R17, R18, R8, R12) live in one pure state machine in the protocol
core. It is keyed by JIDs and driven by a clock the tests replace, so the hardest
requirements are proven by unit tests with fake timers, not by waiting 15 or 30 seconds
against a real server. The service only turns `room.user-activity` into calls on it, and turns
inbound chat states into `user.activity` broadcasts, the event the Matrix service already
uses for remote typing. Answering `disco#info` for a user needs to know who their DM partners
are, and only the database knows that, so the core asks the service through a second
delegate beside `authorizeMucJoin`. ADR 0001 already allows a delegate wherever an answer
cannot be fire-and-forget, so this needs no new ADR, only `architecture.md`.

## Files that change

Protocol core (`src/`):

- `src/xml/namespaces.ts`: `NS_CHATSTATES`, `NS_CAPS`.
- `src/xml/chatStates.ts` (new): the `ChatState` type, `buildChatState()`, and
  `parseChatState()`, which reads no state from a stanza carrying more than one.
- `src/xml/chatStates.spec.ts` (new).
- `src/xml/caps.ts` (new): the identity and feature list of a local user, the XEP-0115 §5.1
  verification string (SHA-1, base64), the `<c/>` element and the `https://rocket.chat` node.
- `src/xml/caps.spec.ts` (new).
- `src/handlers/parse.ts`: `parseChatMessage` returns the message's chat state;
  `parseChatStateMessage` (new) for a `chat` or `normal` message without a body.
- `src/handlers/parse.spec.ts`: the new parsers.
- `src/events.ts`: `chatState?` on `message.received`, `muc.messageReceived` and
  `muc.remoteMessage`; new `message.chatState`, `muc.chatStateReceived`, `muc.remoteChatState`
  and `presence.error`; `id?` on `presence.probe`.
- `src/config.ts`: `MucDelegates` becomes `XMPPServerDelegates` and gains
  `authorizeUserDisco`; `chatStatesEnabled` in the config, default true.
- `src/index.ts`: exports `XMPPServerDelegates` in place of `MucDelegates`, which nothing
  outside the package imports.
- `src/chatstates/OutboundChatStates.ts` (new): the last state sent per sender and target
  (R17), the once-per-change rule, the 15-second wait (R18), the stops of R8, and the setting
  (R12), with an injectable clock.
- `src/chatstates/OutboundChatStates.spec.ts` (new).
- `src/iq/disco.ts`: `disco#info` on a local user's bare JID, with and without the caps node,
  through the delegate; a full JID stays `service-unavailable`.
- `src/iq/disco.spec.ts`: the user JID cases.
- `src/router/StanzaRouter.ts`: emits `message.chatState` for a body-less chat state; tells
  `OutboundChatStates` about every inbound `chat` or `normal` message, by sender and
  addressee, since the core cannot tell partners apart (R8);
  emits `presence.error`; puts the probe's `id` on `presence.probe`; answers user `disco#info`
  asynchronously.
- `src/router/StanzaRouter.spec.ts`: the new dispatch.
- `src/muc/stanzas.ts`: `buildGroupchatMessage` takes an optional chat state; a body-less
  groupchat chat state builder.
- `src/muc/stanzas.spec.ts`: the new builder and the chat state on a groupchat.
- `src/muc/MucRoom.ts`: reflects an occupant's body-less chat state (R9), keeps the chat
  state on a reflected message (R11), sends a local member's chat state from their nick (R7),
  `<active/>` on a local member's message (R11); while chat states are off, reflects no
  body-less chat state, reflects a message with a body without its chat state, and sends no
  new state, but still sends R18's `<paused/>` (R12); and tells the caller when a local
  member leaves (R18).
- `src/muc/MucRoom.spec.ts`, `src/muc/MucService.ts`, `src/muc/MucService.spec.ts`: the new
  event and the enabled flag.
- `src/muc/RemoteMucSession.ts`: reports a body-less chat state, sends one, `<active/>` on
  messages (R11).
- `src/muc/RemoteMucSession.spec.ts`: the same.
- `src/XMPPServer.ts`: owns `OutboundChatStates`; `reportActivity()` for a DM, a hosted room
  or a remote room; `setChatStatesEnabled()`; `<active/>` on `sendChatMessage`,
  `mucBroadcastMessage` and `mucSendToRemoteRoom`; caps, once `authorizeUserDisco` is set,
  and an optional `id` on `sendPresence`; an optional `id` on `sendSubscription`; the
  chat-states flag that disco and the caps read; drops chat states the remote room reflects
  from any of our members' nicks (R10); `stop()` discards `OutboundChatStates` and
  cancels its timers.
- `src/XMPPServer.spec.ts`: the facade cases.

Integration service (`src/service/`):

- `src/service/configuration.ts`: `XMPP_Server_Chat_States_Enabled` in the key list and in
  `XMPPServerConfiguration`, default true.
- `src/service/XMPPServerService.ts`: the `room.user-activity` handler, tracked in the
  handler metrics like the inbound handlers; the `authorizeUserDisco` delegate; inbound chat
  state handlers for DMs, hosted rooms and remote rooms, and their four events in
  `INBOUND_EVENTS`; clearing on presence and on leave; `applyConfiguration` acting on
  changes of the chat-states and presence settings whether or not the listener restarts,
  and `toCoreConfig` passing `chatStatesEnabled`; `stopServer` clearing every indicator
  (R19); probe answers and the current presence after `subscribed`.
- `src/service/helpers/typingIndicators.ts` (new): the indicators the service shows, keyed by
  room and remote user, renewed before the client's 15-second expiry and cleared after 30
  seconds without a new chat state; remembers the name each was shown under.
- `src/service/helpers/typingIndicators.spec.ts` (new).
- `src/service/helpers/activityDisplayName.ts` (new): the name a user is shown under in the
  activity stream (`UI_Use_Real_Name`), and the one remote-muc R6 would give an occupant with
  no record yet.
- `src/service/helpers/activityDisplayName.spec.ts` (new).

Tests:

- `tests/integration/chat-states.spec.ts` (new): two `XMPPServer` instances over loopback,
  one with the service attached and its models mocked, as in `service-observer.spec.ts`.
- `tests/integration/routing.spec.ts`: a chat state and a probe's id cross S2S.
- `tests/integration/service-unaddressable.spec.ts`: a user with no JID sends no chat state.
- `tests/end-to-end/chat-states.spec.ts` (new): on the Openfire stack.
- `tests/end-to-end/presence.spec.ts`: caps on presence, the probe a contact's server sends.
- `tests/end-to-end/helper/xmpp-client.ts`: `sendChatState()`, `sendGroupchatChatState()`.
- `tests/end-to-end/helper/predicates.ts`: `chatStateOf()`, `isChatState()`, `capsOf()`.
- `tests/end-to-end/helper/rocketchat.ts`: `reportTyping()` and `observeTyping()` on top of
  the `DDPListener` the suite already uses (`publishUserActivity`, `observeUserActivity`).

The Rocket.Chat server and shared packages:

- `apps/meteor/server/settings/federation-service.ts`: `XMPP_Server_Chat_States_Enabled`,
  boolean, default true, `enterprise`, module `federation`, `invalidValue: false`, behind
  `XMPP_Server_Enabled`.
- `packages/i18n/src/locales/en.i18n.json`: its label and description.
- `.changeset/xmpp-chat-states.md` (new): `@rocket.chat/meteor`, `@rocket.chat/i18n`,
  `@rocket.chat/xmpp-server`.

Docs:

- `docs/adr/0018-presence-probes-are-answered-for-dm-partners.md` (new): supersedes 0010,
  keeping its decision.
- `docs/adr/0010-presence-subscriptions-auto-accepted-only-from-dm-partners.md`: status
  `superseded by 0018`.
- `docs/specs/direct-messages.md`: R5 and the Out of scope entry on chat states.
- `docs/specs/message-corrections.md`: R1; a requirement naming `urn:xmpp:message-correct:0`
  on a user's JID.
- `docs/specs/hosted-muc.md`: R13, R14.
- `docs/specs/remote-muc.md`: R8; a requirement naming `jabber:x:conference` on a user's JID.
- `docs/specs/ping.md`: a requirement naming `urn:xmpp:ping` on a user's JID, which ping R1
  already answers.
- `docs/specs/service-discovery.md`: R8 and the Out of scope entry on XEP-0115; its `code`
  and `tests` lists.
- `docs/specs/presence.md`: R1, R3, R4, R5, R6, the Out of scope entry "Answering probes",
  and new requirements for R15 and R13's sentence on presence being turned back on; `adrs`
  gains 0018, `tests` gains `tests/integration/chat-states.spec.ts`.
- `docs/specs/chat-states.md`: R15 and that sentence of R13 struck through, pointing to
  presence; Design, `adrs` (0018), `code`, `tests`, status.
- `docs/architecture.md`: in step 2, the two sentences naming `authorizeMucJoin` as the only
  request/response hook and the two lines naming `MucDelegates`; in step 12, the module map,
  events and the service's chat state handlers.
- `docs/operations.md`: `XMPP_Server_Chat_States_Enabled` in the settings table.
- `docs/compliance.md`: the XEP-0085, XEP-0115, XEP-0030, XEP-0045 and RFC 6121 rows.
- `docs/plans/chat-states.md`: status `done`.

## Order of work

Each step is one commit, with its tests. Steps 1 to 7 touch only the protocol core and
prove what they add in unit or integration tests. End-to-end tests come with the service
steps, the first ones that a real peer can observe.

1. **Chat state stanzas.** `NS_CHATSTATES`, `xml/chatStates.ts`, the parsers, the
   `message.chatState` event and the chat state on `message.received`; every other new event
   type comes with the step that emits it (steps 5 to 7). The router emits
   `message.chatState` for a `chat` or `normal` message without a body that carries exactly
   one chat state, never `message.received`; `message.received` carries the chat state of a
   message with a body. R3 (a stanza with two states carries none), R4 (a chat state alone
   is never a message).

2. **Caps and user disco.** `xml/caps.ts`; `disco.ts` answers `disco#info` on a local user's
   bare JID when `authorizeUserDisco` allows the requester, with identity
   `account/registered` and the features of R6, echoes the node `https://rocket.chat#<ver>`
   when `<ver>` is the current one, answers `item-not-found` for any other node, and
   `service-unavailable` to a refused requester, to a full JID and when no delegate is set
   (decode-only mode). The feature list and `<ver>` follow the chat-states flag the facade
   holds, read on every query, so that step 4's `setChatStatesEnabled()` changes them at
   runtime; `chatStatesEnabled` in the config only sets it at start. In `architecture.md`,
   the two sentences naming `authorizeMucJoin` as the only request/response hook name both
   delegates, and `MucDelegates` becomes `XMPPServerDelegates`, so it never disagrees with
   `config.ts`. No other spec changes
   here: until step 8 passes the delegate, the running service still answers every user
   `disco#info` `service-unavailable`, as service-discovery R8 says today. R6, R14, R12 (the
   feature left out).

3. **`OutboundChatStates`.** The state machine, alone, with an injected clock: a typing
   report sends `<composing/>` unless it is the last state sent; a report without typing
   after `<composing/>` sends `<paused/>`; the 15-second wait after the last typing report
   sends `<paused/>`, ends with nothing on any other state going out or on an R8 stop, and
   survives a change of the setting; a message with a body sends `<active/>` and records it;
   a partner's reply without a chat state stops everything to them when a state was sent
   since the session began or since the last stop; a partner's chat state lifts the stop;
   a message with neither a body nor a chat state, such as a receipt or a read marker,
   neither stops nor lifts; changing the setting discards every stop and last state; while
   off, reports renew nothing, messages get no `<active/>` and no stop is recorded. Room
   targets are kept per member and room, recorded even when nobody receives them, and never
   stopped. Disposing of it cancels every wait. R1, R8, R16, R17, R18, R12.

4. **Chat states in DMs, in the core.** `XMPPServer.reportActivity()` for a DM sends what
   `OutboundChatStates` decides; `sendChatMessage` carries `<active/>` unless R8 stopped the
   partner, corrections included; the router feeds every inbound `chat` or `normal` message,
   with or without a body, to R8 by sender and addressee before emitting it, and one from a
   JID nothing was sent to changes nothing; `setChatStatesEnabled()`, which also changes
   what disco answers (step 7 puts its `<ver>` on presence); `stop()` disposes of
   `OutboundChatStates`, so no wait fires on a stopped server. In the same commit,
   direct-messages R5 and its Out of scope entry, and the DM half of message-corrections R1,
   change. R1, R2, R8, R16, R18.

5. **Chat states in hosted rooms, in the core.** `MucRoom` reflects a body-less chat state
   from a current occupant to every remote occupant, sender included, with its id, and
   emits `chatStateReceived`; a non-occupant's goes nowhere; a reflected message keeps its
   chat state; a local member's state goes from their nick to every remote occupant; a local
   member's message carries `<active/>`. While chat states are off the room reflects no
   body-less chat state, still reflects every message with a body (hosted-muc R13) but
   without the chat state the occupant put on it, and sends no new state; the `<paused/>`
   that R18 sends to end a member's earlier `<composing/>` still goes to every remote
   occupant, as R12 allows.
   `removeLocalOccupant` ends the member's R18 wait. `muc.messageReceived` carries the chat
   state. hosted-muc R13 and R14 change in the same commit. R7, R9, R11, R12, R18.

6. **Chat states in remote rooms, in the core.** `RemoteMucSession` reports a body-less chat
   state and sends one; its messages carry `<active/>`. The facade emits
   `muc.remoteChatState`, drops a state from a nick any of our sessions in that room holds,
   and sends nothing for a member without a session, without joining.
   `muc.remoteMessage` carries the chat state. remote-muc R8 and the room half of
   message-corrections R1 change in the same commit. R7, R10, R11.

7. **Caps on presence; probes and errors in the router.** `sendPresence` adds `<c/>` with the
   current `<ver>` once `authorizeUserDisco` is set, and takes an optional `id`. Until step 8
   passes the delegate, the running service therefore advertises no node it would refuse
   to describe. `sendSubscription` takes an optional `id`, for the `unsubscribed` that
   answers a probe; the router puts the probe's `id` on `presence.probe` and emits
   `presence.error` for an `error` presence. R13 (the element), R3 (the error presence
   reaches the service), R15 (the probe's id).

8. **The service sends chat states.** `configuration.ts` reads
   `XMPP_Server_Chat_States_Enabled` (default true while the Rocket.Chat server does not define it yet).
   `XMPPServerService` subscribes to `room.user-activity`, finds the room's role with a
   `xmppFederation` projection, skips users who are not local and, after the room check,
   users with no JID (addressing R13), and calls `reportActivity` for a DM, a hosted room
   (nick = username) or a remote room. The handler runs through `track()`, whose event type
   widens to take `room.user-activity`, so its rate, failures and latency show in `/stats`
   and `/metrics` with the inbound handlers'. `applyConfiguration` handles
   a change of the setting on both of its branches: without a restart it calls
   `setChatStatesEnabled`; when the listener restarts anyway, `toCoreConfig` passes
   `chatStatesEnabled` to the new core. The setting stays out of `fingerprintOf`, so changing
   it alone never restarts the listener. The service passes `authorizeUserDisco`: the user
   exists and `Rooms.findOneXMPPDirectMessageByUserIdAndRemoteJid` finds the requester's bare
   JID. In the same commit, now that the running service answers them, service-discovery R8,
   its Out of scope entry and its `code` and `tests` lists change, and ping,
   message-corrections and remote-muc each gain the requirement that names their feature on
   a user's JID. Adds the end-to-end helpers, the first `chat-states.spec.ts` cases and the
   addressing R13 case of `service-unaddressable.spec.ts`. R1, R2, R6, R7, R8, R11, R12,
   R14, R16.

9. **The service shows chat states.** `typingIndicators.ts` and `activityDisplayName.ts`.
   `message.chatState` and `message.received` with a chat state show or clear the partner in
   their existing DM, and a message without one clears it; a chat state from anyone else, or
   to a username that does not exist, is dropped with no room created. Whether the sender
   is a partner is decided before `onIncomingDirectMessage` creates the DM, so the first
   message from a new contact is stored (direct-messages R1) but its chat state shows
   nothing. `muc.chatStateReceived`
   and `muc.messageReceived` do the same for a hosted room's occupant (`gone` changes
   nothing; `muc.occupantLeft`, kick included, clears). `muc.remoteChatState` and
   `muc.remoteMessage` do it for the occupant remote-muc R6 resolves, without creating a
   record, the latest copy from any session winning and a copy of the state already shown
   changing nothing. An `unavailable` presence without a resource, or `presence.error` from
   a bare JID, clears the partner while presence is enabled. Turning the setting off clears
   every indicator at once, whether or not the listener restarts; while off, nothing is
   shown. `message.chatState`, `muc.chatStateReceived`, `muc.remoteChatState` and
   `presence.error` join `INBOUND_EVENTS`, so `/stats` counts them
   (configuration-and-lifecycle R13). `stopServer` clears every indicator and cancels its
   timers, whether XMPP is turned off, the license loses `federation`, the listener restarts
   or the service stops. R3, R4, R5, R9, R10, R12, R19.

10. **The server setting.** `XMPP_Server_Chat_States_Enabled` and its i18n strings, its row
    in `docs/operations.md`, and the changeset. The end-to-end cases that turn it off and on come with it, since they need
    the setting to exist. R12.

11. **Caps and probes in the service; presence takes them over.** When the chat-states
    setting changes while presence is enabled, every local user with an XMPP DM whose status
    presence R1 sends as available sends their current presence, with the new `<ver>`, to
    each partner; when presence is turned back on, every one of them does, `unavailable`
    included. Both happen on either branch of `applyConfiguration`, with or without a restart
    of the listener. A `subscribe` from a partner is answered `subscribed`, then the current
    presence, then `subscribe`. A probe from a partner to the bare JID is answered with the
    current presence; to a full JID, with `unavailable` from the bare JID; from anyone else,
    or to a username that does not exist, with `unsubscribed`; `unavailable` and
    `unsubscribed` carry the probe's id; nothing while presence is off. Users and DMs are
    read with existing model methods (`Rooms.findByXMPPRole('dm')`, `Users.findByIds`).
    In the same commit: ADR 0018 supersedes 0010; presence R1, R3, R4, R5, R6 and its Out of
    scope entry change; presence gains R7 (the current presence after accepting a
    subscription), R8 (answering probes) and R9 (every presence sent again when presence is
    turned back on), and its `adrs` and `tests` lists follow; chat-states R15 and R13's sentence on presence are struck through,
    pointing to them. The tests cite presence R7 to R9. R13, R15.

12. **Close the round.** chat-states Design (the shape above, coarsely), `adrs`, `code`,
    `tests`, status `implemented`; this plan `done`; `architecture.md`; the compliance rows, whose
    notes drop "(not implemented)". The end-to-end suite has been run on the Openfire stack,
    and the PR says so.

## Risks

**Peers reading the standard differently.**

- _Who looks up our caps._ ejabberd's `mod_caps` and Prosody's `mod_pep` send the caps
  `disco#info` from the JID of the local user who received the presence, so the requester is
  the DM partner and R6 answers it (as read in their source during the plan review, not yet
  seen on the wire). Openfire queries from its server domain, which R6 refuses and accepts
  (Q11): it caches nothing and asks again at each presence, so on the Openfire stack a
  refused caps query per presence is expected. That Gajim and Conversations query from the
  client's own JID is
  unverified. Step 11's end-to-end run logs every refused user `disco#info` with its
  requester at debug level, so a requester R6 does not expect shows up there.
- _ejabberd and Client State Indication._ ejabberd's `mod_client_state` holds back or drops
  chat states to clients that declare themselves inactive. The end-to-end client never sends
  CSI; a missing chat state in a run points there first.
- _The caps hash._ A `<ver>` that does not match what the node's `disco#info` returns makes
  clients distrust the caps and fall back to never sending chat states. `caps.spec.ts`
  checks the example of XEP-0115 §5.2, and the end-to-end case recomputes `<ver>` from the
  answer with its own code, not with `caps.ts`.
- _Rooms that drop or refuse chat states._ Openfire answers `forbidden` in a moderated room
  for a member without voice; the spec ignores the error. Prosody may be configured to strip
  body-less groupchat. The stack (`yarn test:e2e:stack`) covers Openfire;
  Prosody and ejabberd are not covered by any suite, and the PR says so.
- _A `<paused/>` just before a message._ R16 accepts it; a client that shows `paused` as a
  state of its own would flash it. Gajim does not. Not tested.

**Load.** `room.user-activity` reaches the service for every typing report in every room of
the workspace, about every 5 seconds per typing user, and Matrix already does one lookup per
report too. Step 8 reads only `xmppFederation` and stops at the first check for a room that
is not an XMPP room. Its handler is counted under `room.user-activity` in `/stats` and
`/metrics`, so the rate and latency of these lookups, and the event-loop lag they cause, can
be read there. If they show, a cache of XMPP room ids is a change inside the service, not to
this plan.

**Interpretations the plan makes.** An engineer should confirm each:

- A member of a remote room with no session records no last state sent: R17's exception
  ("recorded even when … no remote occupant") is stated for hosted rooms only.
- In a remote room, a repeated copy of the state already shown does not restart the
  30-second clear (R10 "changes nothing"), since several of our sessions receive copies. In
  a DM and in a hosted room, which gets no copies, any chat state restarts it (R3 "no new
  chat state", which R9 refers to).
- R13's "every presence" is the availability presence of presence R1, `unavailable`
  included, and the answers to probes. Subscription presence (`subscribe`, `subscribed`,
  `unsubscribed`) carries no `<c/>`.
- The answer to a probe with the current available presence carries no `id`; R15 gives the
  probe's id only to `unavailable` and `unsubscribed`.
- An indicator the service shows is renewed every 5 seconds, the period the Rocket.Chat
  client renews its own (`apps/meteor/client/lib/UserAction.ts`).
- When `authorizeUserDisco` fails, the IQ is answered `service-unavailable`, as for a
  refused requester, and the failure is logged: RFC 6120 requires an answer, and a different
  error would tell a stranger the user exists.
- The `account/registered` identity has no name, so the verification string starts
  `account/registered//<`. Any name would change `<ver>`.
- `chatStatesEnabled` stays out of the listener's fingerprint: changing it never restarts
  the listener.
- Turning chat states off in the same save as a setting that restarts the listener is a
  restart (R8): the old core is stopped with its R18 waits, so no `<paused/>` goes out and
  partners keep a `<composing/>` until the user's next message or their client's expiry, as
  R18 accepts for a restart. R18's "within 15 seconds of the turn-off" holds only for a
  turn-off that does not restart the listener.
- The core puts `<c/>` on presence only once `authorizeUserDisco` is set: without it the
  core answers no user `disco#info` (step 2), so peers would query a node in vain. The
  service sets it whenever it reads the database; in decode-only mode, which must not,
  presence carries no `<c/>`.

**Work stopping halfway.** Nothing durable changes until step 10, which adds one setting
document; a service that does not read it yet behaves as if it were on. Within the branch,
step 4 must not ship without step 3's R8 stop: `<active/>` on every message without it would
keep sending chat states to partners who answer without them. Steps 4 to 6, 8 and 11 change
other specs' requirements in the same commit as the code that makes them true at runtime,
so the spec text and the running code never disagree at any commit. That is why step 2,
whose disco answers need step 8's delegate, changes no other spec.

**Requirements that could regress.**

- direct-messages R3: a body-less message must still create nothing. Step 1 emits a separate
  event, and `StanzaRouter.spec.ts` checks that a body-less message without exactly one chat
  state emits no event.
- hosted-muc R13 and R17: a body-less groupchat with no chat state is still dropped, and a
  private message to an occupant, chat state or not, is still refused.
- remote-muc R9: our own reflections are still skipped; step 6 extends that to chat states
  from any member's nick.
- service-discovery R8: a full JID, `disco#items`, and a requester that is not a partner keep
  `service-unavailable`.
- presence R6: `unsubscribed` to a prober that is not a partner is the one presence a
  stranger now receives; step 11 changes R6 to say so.
- Matrix federation: both services consume `room.user-activity` and broadcast
  `user.activity`; the XMPP handler acts only on rooms with `xmppFederation` (ADR 0006).
- configuration-and-lifecycle R13: `/stats` reports decoded events by type only for those in
  `INBOUND_EVENTS`; step 9 adds the four new events there.
- addressing R13: a user with no JID still acts for no one on the XMPP network; step 8 skips
  them for chat states as every other entry point does, and logs each skip with their id as
  addressing R13 requires. While such a user types in an XMPP room, that is a warning about
  every 5 seconds.

## Proof

Unit tests are `src/**/*.spec.ts`, integration tests `tests/integration/*.spec.ts`; both run
in CI. End-to-end tests run on the Openfire stack, on the engineer's machine.

| Requirement | Proven by |
| --- | --- |
| R1 | `src/chatstates/OutboundChatStates.spec.ts`, "sends composing once however many typing reports repeat it (R1)"; `tests/end-to-end/chat-states.spec.ts`, "sends composing when a local user starts typing in a DM (R1)" and "sends composing in a new DM before any message (R1)" |
| R2 | `tests/integration/chat-states.spec.ts`, "puts active on a DM message and on its correction (R2)"; `tests/end-to-end/chat-states.spec.ts`, "carries active on a message sent from Rocket.Chat (R2)" |
| R3 | `src/xml/chatStates.spec.ts`, "reads no chat state from a stanza carrying two (R3)"; `src/service/helpers/typingIndicators.spec.ts`, "keeps a partner shown as typing until 30 seconds pass without a new chat state (R3)" and "clears on any other chat state or a message without one (R3)"; `tests/integration/chat-states.spec.ts`, "clears a partner's typing on unavailable or error presence from their bare JID, not from a resource (R3)"; `tests/end-to-end/chat-states.spec.ts`, "shows the XMPP contact typing in the DM and clears it when their message arrives (R3)" |
| R4 | `src/router/StanzaRouter.spec.ts`, "emits a chat state alone as a chat state, never as a message (R4)"; `tests/end-to-end/chat-states.spec.ts`, "stores a message carrying a chat state as text, and nothing for a chat state alone (R4)" |
| R5 | `tests/integration/chat-states.spec.ts`, "ignores a chat state from a JID with no DM with the user, creating no room and answering nothing (R5)" and "ignores a chat state to a username that does not exist (R5)" and "stores a message with a body and a chat state from a non-partner, and shows no indicator (R5)" |
| R6 | `src/iq/disco.spec.ts`, "answers disco#info on a local user's bare JID to their DM partner (R6)" and "answers service-unavailable to any other requester and for an unknown user (R6)"; `tests/integration/chat-states.spec.ts`, "answers service-unavailable to disco#info from a DM partner's server domain (R6)"; `tests/end-to-end/chat-states.spec.ts`, "answers disco#info on a local user's JID with chatstates to their DM partner (R6)" |
| R7 | `src/muc/MucRoom.spec.ts`, "sends a local member's chat state from their nick to every remote occupant (R7)"; `src/XMPPServer.spec.ts`, "sends no chat state for a remote-room member without a session, and does not join (R7)"; `tests/end-to-end/chat-states.spec.ts`, "sends a local member's typing to the hosted room's XMPP occupants (R7)" and "sends a local member's typing to the remote room from their session (R7)" |
| R8 | `src/chatstates/OutboundChatStates.spec.ts`, "stops every chat state to a partner who replies without one, until they send one (R8)" and "takes a message without a chat state for no reply when none was sent since the session began (R8)", "neither stops nor lifts on a message with neither a body nor a chat state (R8)" and "never stops a room target (R8)"; `src/XMPPServer.spec.ts`, "keeps sending chat states to a partner after their receipt or read marker (R8)"; `tests/end-to-end/chat-states.spec.ts`, "stops sending chat states to a contact who replies without them (R8)" |
| R9 | `src/muc/MucRoom.spec.ts`, "reflects an occupant's chat state to every remote occupant, sender included, with its id (R9)" and "reflects nothing from a non-occupant (R9)"; `src/service/helpers/typingIndicators.spec.ts`, "leaves a room occupant's indicator as it is on gone (R9)"; `tests/end-to-end/chat-states.spec.ts`, "shows an XMPP occupant typing in the hosted channel and clears it when they leave (R9)" |
| R10 | `src/XMPPServer.spec.ts`, "ignores a chat state the remote room reflects from any of our members' nicks (R10)"; `src/service/helpers/typingIndicators.spec.ts`, "follows the latest copy from any session, and a copy of the state shown changes nothing (R10)" and "clears under the name it was shown with (R10)"; `src/service/helpers/activityDisplayName.spec.ts`, "names an occupant with no record as remote-muc R6 would (R10)"; `tests/end-to-end/chat-states.spec.ts`, "shows a remote occupant typing in the mirrored channel (R10)" |
| R11 | `src/muc/MucRoom.spec.ts`, "keeps the chat state an occupant put on a reflected message (R11)" and "puts active on a local member's message (R11)"; `src/muc/RemoteMucSession.spec.ts`, "puts active on a message to the remote room (R11)"; `src/XMPPServer.spec.ts`, "puts active on a member's correction in a hosted room and in a remote room (R11)"; `tests/end-to-end/chat-states.spec.ts`, "carries active on a member's message to the hosted room (R11)" |
| R12 | `src/chatstates/OutboundChatStates.spec.ts`, "discards stops and last states when the setting changes, and renews nothing while it is off (R12)" and "records no stop while chat states are off (R12)"; `src/iq/disco.spec.ts`, "leaves chatstates out of the features while chat states are off (R12)"; `src/XMPPServer.spec.ts`, "drops chatstates from disco#info and changes ver when chat states are turned off at runtime (R12)" and "puts no chat state on a DM, hosted-room or remote-room message while chat states are off (R12)"; `src/muc/MucRoom.spec.ts`, "reflects no body-less chat state while chat states are off (R12)" and "reflects a message with a body without its chat state while chat states are off (R12)"; `tests/integration/chat-states.spec.ts`, "clears every indicator shown when chat states are turned off (R12)" and "applies a change of the setting that comes with a restart of the listener (R12)"; `tests/end-to-end/chat-states.spec.ts`, "sends and shows no chat state while the setting is off (R12)" |
| R13 | `src/xml/caps.spec.ts`, "computes the verification string of XEP-0115 §5.2 (R13)"; `tests/integration/chat-states.spec.ts`, "sends every available user's presence with the new ver when chat states are turned off or on, with or without a restart (R13)"; `src/XMPPServer.spec.ts`, "puts caps on presence only once authorizeUserDisco is set (R13)"; `tests/end-to-end/chat-states.spec.ts`, "carries caps whose ver matches the disco#info of its node (R13, R14)". The sentence on presence being turned back on moves to presence R9: `tests/integration/chat-states.spec.ts`, "sends every user's presence, unavailable included, when presence is turned back on (presence R9)" |
| R14 | `src/iq/disco.spec.ts`, "echoes the caps node with the current ver, and answers item-not-found for any other node (R14)" and "answers service-unavailable on a local user's full JID (R14)"; `tests/end-to-end/chat-states.spec.ts`, "carries caps whose ver matches the disco#info of its node (R13, R14)" |
| R15 | Moves to presence R7 and R8 in step 11. `tests/integration/chat-states.spec.ts`, "sends the current presence between subscribed and subscribe (presence R7)", "answers a partner's probe with the current presence carrying caps (presence R8)", "answers a probe to a full JID with unavailable carrying the probe's id (presence R8)", "answers a probe from anyone else with unsubscribed only, carrying the probe's id (presence R8)", "answers a probe that has no id with no id (presence R8)" and "answers no probe while presence is off (presence R8)"; `tests/end-to-end/presence.spec.ts`, "sends the user's presence with caps when the contact's server probes (R8)" |
| R16 | `src/chatstates/OutboundChatStates.spec.ts`, "sends paused when a report without typing follows composing (R16)" and "sends nothing for a stop that follows a message's active (R16)"; `tests/end-to-end/chat-states.spec.ts`, "sends paused when the local user stops typing (R16)" |
| R17 | `src/chatstates/OutboundChatStates.spec.ts`, "sends no standalone state that is already the last one sent (R17)" and "records a member's last state in a hosted room with no remote occupant (R17)" |
| R18 | `src/chatstates/OutboundChatStates.spec.ts`, "sends paused 15 seconds after the last typing report (R18)", "ends the wait without paused when another state goes out or R8 stops the partner (R18)" and "lets a wait begun before the setting was turned off send its paused (R18)"; `src/muc/MucRoom.spec.ts`, "ends a member's wait without paused when they leave the room (R18)"; `src/XMPPServer.spec.ts`, "sends a member's paused to the hosted room's occupants after chat states are turned off (R18)" and "cancels every wait when the server stops (R18)". Not end-to-end: the wait is 15 seconds, and the unit test drives the clock. |
| R19 | `src/service/helpers/typingIndicators.spec.ts`, "clears every indicator at once and cancels its timers (R19)"; `tests/integration/chat-states.spec.ts`, "clears every indicator when the server stops, whether XMPP is turned off or the listener restarts (R19)" |

The spec changes to other capabilities (direct-messages R5, message-corrections R1,
hosted-muc R13 and R14, remote-muc R8, service-discovery R8, ping, presence) keep their
existing tests, which the steps above update where the wire changes, and add a test for each
new requirement under that spec's own id. `tests/integration/service-unaddressable.spec.ts`
gains "sends no chat state for them (addressing R13)".
