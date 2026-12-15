---
status: implemented
standards: []
code: [../../../apps/meteor/client/lib/rooms/roomTakesMessageAction.ts, ../../../apps/meteor/client/components/message/toolbar/items/actions/ReactionMessageAction.tsx, ../../../apps/meteor/client/components/message/toolbar/items/actions/QuoteMessageAction.tsx, ../../../apps/meteor/client/components/message/toolbar/items/actions/ReplyInThreadMessageAction.tsx]
tests: [../../../apps/meteor/client/lib/rooms/roomTakesMessageAction.spec.ts, ../../../apps/meteor/client/components/message/toolbar/items/actions/ReactionMessageAction.spec.tsx, ../../../apps/meteor/client/components/message/toolbar/items/actions/XmppMessageActions.spec.tsx]
---

# Spec: No reactions, quotes or threads over XMPP

## Summary

In a room or direct message federated over XMPP, the web client offers no reaction, quote or
thread reply on a message. The three actions stay in the message toolbar, greyed out, each saying
why, the way [file uploads](../file-transfer/spec.md) R5 are.

## Motivation

PM decision 2026-12-15, while preparing the AWS hand test for people outside the project. None of
the three reaches members on other servers today, and the client gave no sign of it:

- A reaction stays on this server: the package has no message reactions (XEP-0444).
- A thread reply goes out as an ordinary message. The `<thread/>` element is parsed and can be
  sent, but it is not mapped to Rocket.Chat threads ([direct messages](../../specs/direct-messages.md),
  Out of scope), so remote members read the reply out of its thread.
- A quote goes out as text with a link to the quoted message on this server, which members on
  other servers cannot open. The package has no message replies (XEP-0461).

FMN Spiral 6 asks for none of them: the service instructions name no thread, reply or reaction
extension.

## Behaviour

- **R1** In a room or direct message federated over XMPP, the message toolbar MUST show *Add
  reaction* disabled, saying that reactions can't reach members on other servers over XMPP, and
  MUST NOT show the quick reactions.
- **R2** There, *Quote* MUST be disabled, saying that quotes can't reach members on other servers
  over XMPP.
- **R3** There, *Reply in thread* MUST be disabled, saying that threads can't reach members on other
  servers over XMPP.
- **R4** The client MUST read each of R1 to R3 from one check per action, which XMPP support for
  that action turns on when it exists. An action that would be hidden anyway (no subscription,
  read-only room, threads turned off) stays hidden. Rooms not federated over XMPP are unchanged.

## Design

`roomTakesMessageAction` in `apps/meteor/client/lib/rooms/roomTakesMessageAction.ts` answers per
action, next to `roomTakesFiles`. `ReactionMessageAction`, `QuoteMessageAction` and
`ReplyInThreadMessageAction` read it and pass `disabled` and the reason as the title of their
`MessageToolbarItem`, so every toolbar context (room, thread panel, mobile) gets the same rule.

## Out of scope

- Refusing the three on the server: a reaction, a quote or a thread reply sent through the REST API
  in such a room is still accepted, and stays local or goes out flat as described above. Open
  question for the PM (Q1).
- Reactions already on a message, and threads that exist from before the room was federated.
- Pasting a message link into the composer, which also quotes.
- The other message actions: forward, reply in direct message, start a discussion.

## Open questions

- **Q1** Should the server refuse a reaction, quote or thread reply in a room federated over XMPP,
  so that API clients and bots follow the same rule as the web client?

## Known defects

None.

## References

- FMN Spiral 6 Service Instructions for Text-based Collaboration v6.0.0 (no requirement on threads,
  replies or reactions).
- XEP-0201 Best Practices for Message Threads, XEP-0444 Message Reactions, XEP-0461 Message Replies.
