# Peer clearances live in the integration layer's database

- **Status:** accepted
- **Date:** 2026-12
- **Scope:** `src/service/`, the peer clearance collection and REST; [spec R5, R6](../spec.md)

## Decision

The clearance of each remote domain is a record in a collection owned by this project, edited
through `abac/xmpp/peers/:domain/clearance` and the Security labels admin tab, and audited. The
service holds a cache rebuilt from the collection at start and after every change, on every
instance. A domain without a record is cleared for nothing.

## Why

ADR 0012 keeps the core's state ephemeral and derived from the database. The native project has
no per-domain object to hang a clearance on, and this project does not change its data model.

### Alternatives rejected

- **A setting holding a JSON map of domains.** Settings have no audit of individual changes and
  no validation against the policy.
- **Store it on the native project's domain state.** That state is in memory only, and adding to
  it would edit the native project's model.

## Consequences

If the native project later adds a per-domain record, merging the two is a follow-up. Removing
the policy leaves the records in place but unusable, since nothing labelled is exchanged without
a policy.
