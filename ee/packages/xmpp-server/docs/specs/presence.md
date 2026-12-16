---
status: partial
standards: [RFC 6121]
adrs: [0006, 0010, 0018]
code:
  [
    src/handlers/parse.ts,
    src/router/StanzaRouter.ts,
    src/XMPPServer.ts,
    src/service/helpers/presence.ts,
    src/service/XMPPServerService.ts,
  ]
tests:
  [
    src/service/helpers/presence.spec.ts,
    src/XMPPServer.spec.ts,
    src/router/StanzaRouter.spec.ts,
    tests/integration/routing.spec.ts,
    tests/integration/chat-states.spec.ts,
    tests/end-to-end/presence.spec.ts,
  ]
---

# Spec: Presence

## Summary

Rocket.Chat users and their XMPP DM partners see each other's availability. Subscriptions
are implicit: sharing a DM is the subscription
([ADR 0018](../adr/0018-presence-probes-are-answered-for-dm-partners.md)).

## Motivation

XMPP clients show contacts as online or offline and some refuse to start a chat with an
offline contact. A Rocket.Chat user who never appears online is a worse correspondent than
a bot.

## Behaviour

- **R1** When a local user's status changes and presence is enabled, their current presence
  is sent from their JID to the `with` JID of every XMPP DM room they are in. A local user's
  current presence is a `<presence/>` that maps their status: `online` as available, `away`
  with `<show>away</show>`, `busy` with `<show>dnd</show>`, anything else as
  `type='unavailable'`. It carries the entity caps of [chat-states R13](chat-states.md).
  R7, R9 and R8's answer to a probe of the user's bare JID send this presence; R8 answers a
  probe of a full JID with `unavailable` whatever the status, and gives its answers the
  `id` it says.
- **R2** An availability `<presence/>` from a known remote user, when presence is enabled,
  sets that user's status: `unavailable` to offline, `<show>` `away` or `xa` to away, `dnd`
  to busy, otherwise online. The change is stored as both `status` and `statusDefault` and
  broadcast like any local status change.
- **R3** A `<presence type='subscribe'/>` to a local user who already shares an XMPP DM room
  with the sender is answered `subscribed`, then with the user's current presence (R7), then
  with our own `subscribe`. One to a local user who shares no such room is answered
  `unsubscribed` and nothing else, a Rocket.Chat decision in place of the approval RFC 6121
  §3.1.3 leaves to the user. One to a username that does not exist MUST be ignored (RFC 6121
  §8.5.1). Nothing is stored.
- **R4** `subscribed`, `unsubscribe` and `unsubscribed` from a peer are decoded and counted
  but have no effect. A `probe` is answered as R8 says.
- **R5** With `XMPP_Server_Presence_Enabled` off, no presence is sent, no subscription
  request or probe is answered, and inbound presence is ignored. Turning it back on sends
  every local user's current presence (R9).
- **R6** No presence but `unsubscribed` is ever sent to a JID the user does not share a DM
  with: the `unsubscribed` that answers its subscription request (R3) or its probe (R8). Such
  a JID never receives the user's availability.
- **R7** While presence is enabled, a local user's current presence (R1) MUST be sent from
  their bare JID to a DM partner right after the server answers that partner's `subscribe`
  with `subscribed` and before its own `subscribe` (R3), so the partner sees the user's
  status, and their caps, without waiting for it to change (RFC 6121 §3.1.5).
- **R8** While presence is enabled, a `<presence type='probe'/>` to a local user's bare JID
  from a JID whose bare JID is `xmppFederation.with` of an XMPP DM room with that user MUST
  be answered with the user's current presence (R1), from that bare JID, so `unavailable`
  when the user is offline. A probe from that partner to a full JID of the user MUST be
  answered with `unavailable` from the user's bare JID whatever the user's status, a
  Rocket.Chat decision: a local user's presence to their partners comes from the bare JID,
  and the `/rocketchat` resource of a remote-room session ([ADR
  0009](../adr/0009-one-remote-muc-session-per-local-member.md)) sends presence only to its
  room, so no full JID of theirs is available to the partner. A probe from any other JID, or
  to a username that does not exist, MUST be answered with `<presence type='unsubscribed'/>`
  from the bare JID of the address it was sent to, and with nothing else. An `unavailable`
  or `unsubscribed` answer carries the probe's `id` when the probe has one, and no `id`
  otherwise; an available answer carries no `id`, since the presence it repeats has none.
  With presence off, a probe MUST NOT be answered (R5) (RFC 6121 §4.3.2, §4.3.2.1, §8.5.1;
  [ADR 0018](../adr/0018-presence-probes-are-answered-for-dm-partners.md)).
- **R9** When `XMPP_Server_Presence_Enabled` is turned back on, whether or not the listener
  restarts with the change, every local user's current presence (R1), `unavailable`
  included, MUST be sent to each of their DM partners, so that no partner keeps an
  availability or caps from before it was turned off. A service that starts with it on sends
  nothing until a status changes (Q1) (XEP-0115 §6.1).

## Design

The router emits `presence.received` for availability presence and one event per
subscription type. The service maps status to presence and back in
`src/service/helpers/presence.ts`. Outbound fan-out listens on the broker event
`presence.status`, the same source the Matrix service uses, and looks up the user's `dm`
rooms. Subscription requests and probes are answered by the service, which reads the user
and the DM room for each, and sends nothing when presence was turned off or the listener
restarted during those reads (R5). When a setting change makes presence R9 or
[chat-states R13](chat-states.md) send presence again, the service reads every XMPP DM and
its members once and sends detached from the reconfiguration that triggered it; a resend
the listener did not finish before a restart is sent again from the new listener.

## Out of scope

- Roster storage and a roster UI.
- The time a user went offline, as a `<delay/>` on the `unavailable` that answers a probe
  (R8), which RFC 6121 §4.3.2 says the answer SHOULD carry: Rocket.Chat keeps no such time
  and shows none to its own users.
- Status text: `<status/>` is parsed but not stored; `statusText` is not sent.
- Presence priority and multiple resources.
- Presence into and out of rooms is specified in [hosted-muc](hosted-muc.md) and
  [remote-muc](remote-muc.md).

## Known defects

### D4 A presence resend drops the partners beyond the outbound queue

A resend (R9, [chat-states R13](chat-states.md)) starts the send to every DM partner at
once. While the connection to a peer domain is being set up, at most 256 stanzas
(`outboundQueueLimit`) wait for it; the rest are refused, and the resend counts them as
sent. With more than 256 DM pairs to one such domain, the partners past the limit keep the
availability and caps they had until that user's status next changes, and anything else
sent to that domain while the queue is full is refused too, a DM message included. Openfire
holds up to 2000 stanzas per domain pair while it connects and bounces the rest the same
way. Where: `XMPPServerService.resendLocalPresence`, `S2SManager.sendStanza`. Test:
`tests/integration/chat-states.spec.ts`, "sends the new caps to every DM partner on a peer
domain that is still connecting, past the outbound queue (presence D4)"; the end-to-end
stack cannot hold its XMPP server mid-connection, so this one is an integration test.

### D5 A presence read before a status change can be sent after it

The answer to a probe (R8), the current presence after `subscribed` (R7) and a resend (R9)
read the user's status, then read the DMs or wait for a route, and send the status they
read. A status change broadcast in between (R1) reaches the partner first and the older
presence follows it, so the partner shows the older status until the next change. RFC 6121
§4.3.2 requires the answer to a probe to carry the user's last presence; Openfire answers
from the session's live presence. Two quick status changes can reach a partner in the wrong
order the same way, since R1 reads the DMs before each send. Where:
`XMPPServerService.onPresenceProbe`, `onSubscriptionRequest`, `resendLocalPresence`,
`broadcastLocalPresence`. Test: `tests/integration/chat-states.spec.ts`, "answers a probe
with the status a change made while the probe was read (presence D5)", for the probe; the
others share its cause.

### D6 A subscription request to a username that does not exist is answered

A `subscribe` to a username that no local user has is answered `unsubscribed`, where R3 and
RFC 6121 §8.5.1 require it to be ignored. It predates chat states. Where:
`XMPPServerService.onSubscriptionRequest`, which answers it as it answers a local user who
shares no DM with the sender. Test: `tests/integration/chat-states.spec.ts`, "ignores a
subscription request to a username that does not exist (presence D6)".

## Open questions

- **Q1** Should the service send the current presence of every user with XMPP DMs when a
  peer domain connects, so contacts learn the status without waiting for a change?
- **Q2** Should `unavailable` be sent for every user when the service stops?

## References

- RFC 6121 §3 (subscriptions), §3.1.5 (current presence after approving a subscription), §4
  (exchanging presence), §4.3.2 (answering a probe), §4.3.2.1 (the `id` of a probe's
  answer), §8.5.1 (a probe to an account that does not exist)
- XEP-0115 §6.1 (caps in presence)
- [ADR 0010](../adr/0010-presence-subscriptions-auto-accepted-only-from-dm-partners.md),
  superseded by [ADR 0018](../adr/0018-presence-probes-are-answered-for-dm-partners.md)
