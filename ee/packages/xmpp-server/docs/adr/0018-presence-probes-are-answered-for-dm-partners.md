# Presence probes are answered for DM partners

- **Status:** accepted
- **Date:** 2026-12
- **Scope:** `src/service/XMPPServerService.ts` (`onSubscriptionRequest`, `onPresenceProbe`, `broadcastLocalPresence`), [presence](../specs/presence.md) R3, R6, R7, R8

## Decision

This decision supersedes [ADR
0010](0010-presence-subscriptions-auto-accepted-only-from-dm-partners.md) and keeps all of
it: the DM room is the subscription. It adds what the server answers on the user's behalf.

- An inbound `<presence type='subscribe'/>` to a local user who already shares an XMPP DM
  room with the sender is answered with `subscribed`, then the user's current presence, then
  our own `subscribe`; one to a local user who shares no such room, with `unsubscribed` and
  nothing else. One to a username that does not exist is ignored, as RFC 6121 §8.5.1
  requires. No roster is stored.
- An inbound `<presence type='probe'/>` from a DM partner is answered with the local user's
  current presence, from their bare JID; a probe to one of the user's full JIDs, with
  `unavailable` from the bare JID. A probe from anyone else, or to a username that does not
  exist, is answered with `unsubscribed` and nothing else.
- Outbound presence is fanned out to the remote bare JID of every XMPP DM room the local user
  is in.
- All of it is gated by `XMPP_Server_Presence_Enabled`.

## Why

Rocket.Chat has no roster and no UI for approving a presence request, so the subscription is
derived from an existing DM, as ADR 0010 explains: people a user talks to see their status,
and nobody else does.

A contact's server learns a user's presence on its own initiative only by probing, when the
contact logs in (RFC 6121 §4.3.1). Leaving probes unanswered meant a contact who logged in
saw the Rocket.Chat user offline until their next status change. It also meant the contact's
client never got the entity caps that presence carries, which clients such as Gajim read
before they put `<active/>` on a message ([chat-states R13](../specs/chat-states.md)). RFC
6121 §3.1.5 has the approving side send current presence right after `subscribed`, for the
same reason.

The answer to a stranger's probe is the `unsubscribed` RFC 6121 §4.3.2 asks for, as Prosody
sends. A server probes only contacts its roster says it is subscribed to, and acts on the
answer only then (§3.2.3), so `unsubscribed` clears a subscription a deleted DM left behind
and tells no one else anything a refused `subscribe` does not already tell them.

### Alternatives rejected

- **Leave probes unanswered**, as ADR 0010 did. Contacts see the user offline after they log
  in, and never learn the caps that let chat states start.
- **Answer every prober with the user's presence.** Leaks status to any domain that asks.
- **Ignore a stranger's probe instead of answering `unsubscribed`.** RFC 6121 §4.3.2 says the
  server SHOULD answer, and silence leaves a stale subscription in the contact's roster
  forever.

## Consequences

- ADR 0010's consequence that probes are not answered no longer holds; its other
  consequences do. The policy is still fixed, with no setting beyond turning presence off
  and no per-user choice, and a remote user who never opened a DM still cannot subscribe.
- A JID that shares no DM with the user receives one kind of presence from them, the
  `unsubscribed` that answers its `subscribe` or its probe, and never their availability.
- Each probe costs a user lookup and a DM lookup; a contact's server sends one per login of
  the contact, so the load follows logins, not messages.
- `presence.subscribed` and `presence.unsubscribed` are still emitted by the core and only
  counted by the service.
