---
status: implemented
standards: [RFC 6121]
code: [src/service/XMPPServerService.ts, src/service/helpers/presence.ts]
tests: [src/service/presence.spec.ts]
---

# Spec: Presence that stays current

## Summary

An XMPP contact learns a Rocket.Chat user's status when it logs in and as soon as it is
subscribed, and a Rocket.Chat user sees an XMPP contact as available while any of the contact's
clients is.

## Motivation

Hand tests H11 and H12 (2026-12-10) showed every contact offline on both sides. Part of it was
the test setup: the Gajim users had no roster entries, and a roster belongs to the user's own
server (WI-6.18). The rest was here. The [native presence spec](../../specs/presence.md) sends a
status only when it changes (its R1) and gives a probe no effect (its R4), so a client that logs in
after the last change shows the Rocket.Chat user offline until they change status. Its R2 takes
the last presence received as the user's status, so one of two clients going offline made the
contact offline while the other was still connected. FMN Spiral 6 SREQ-130 and SREQ-1233 ask for
presence that reflects the user. This spec adds to the native one without changing it.

## Behaviour

- **R1** A presence probe from a remote user who shares a direct message with the local user
  (native ADR 0010) MUST be answered with the local user's current presence. A probe from anyone
  else gets no answer, as native R4 has it.
- **R2** When a subscription request is approved (native R3), the local user's current presence
  MUST be sent right after the approval.
- **R3** A remote user's status MUST come from all their available resources: the latest
  presence of a resource still available, and offline once none is. An unavailable presence from
  the bare JID makes every resource unavailable.

## Design

The service answers the `presence.probe` event the core already emits, through the same
`sendPresence` and status mapping native R1 uses. Resources are tracked in memory per remote user,
keyed by resource, most recent last; the stored status is what Rocket.Chat shows.

Agent choices, gaps until the PM confirms them: probes are answered only for direct-message
partners, the same rule native R3 applies to subscriptions; the tracked resources do not survive a
restart of the XMPP service, so until a contact's clients next send presence the stored status
stands.

## Out of scope

- Sending a subscription request when a direct message is created. A contact still has to be
  added on the XMPP side.
- A Rocket.Chat user's own resources: they all go out as `rocketchat` ([full JID R1](../full-jid/spec.md)).

## Known defects

None.

## References

- RFC 6121 sections 4.3 (probes) and 4.5 (unavailable presence).
- [Native presence spec](../../specs/presence.md) R1 to R4; ADR 0010.
- FMN Spiral 6 SREQ-130, SREQ-1233.
