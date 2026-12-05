# Security labels are opaque to the protocol core; decisions are delegated to the integration layer

- **Status:** accepted
- **Date:** 2026-12
- **Scope:** `src/handlers/parse.ts`, `src/muc/`, the outbound builders, `src/service/`; [spec](../spec.md)

## Decision

The protocol core reads a `<securitylabel/>` element off an inbound stanza and puts it on its
event as the raw element, and writes a label element it is given into an outbound stanza. It
never parses the ADatP-4774 label inside, never compares labels and never decides anything about
them. Every decision (does this domain's clearance cover this label, does this room's) is made in
`src/service/`, which asks the ABAC service over the broker.

## Why

ADR 0001 keeps the core free of Rocket.Chat dependencies, and the label engine, the active SPIF
and the clearances all belong to Rocket.Chat. Keeping the core label-blind also leaves the binding
format (still provisional until ADatP-4778.2 is available) in one place, the engine's codec.

### Alternatives rejected

- **Parse labels in the core.** The core would need the SPIF to validate them, which means a
  Rocket.Chat dependency or a second copy of the engine.
- **Decide in the core from a clearance table pushed to it.** Two places would hold the decision
  rules, and they would drift.

## Consequences

The core needs request/response delegates for the decisions it waits on (inbound message,
outbound domains, room join). Every labelled stanza costs a broker round trip to ABAC; caching
belongs in `src/service/`.
