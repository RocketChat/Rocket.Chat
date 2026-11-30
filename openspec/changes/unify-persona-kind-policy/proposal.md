# Proposal

## Why

Bots, app users and the coming AI agents are one concept: an identity that an external system operates. The code has no name for that concept. Three signals mark a user as automated, and they disagree:

- `IUser.type` drives seats, login and room access.
- The `bot` and `app` roles drive permissions, omnichannel routing and presence.
- `message.bot` drives the "Bot" badge.

`IUser.type` is a plain `string`. A new kind such as `agent` compiles everywhere and silently changes the seat count, autocomplete and the Exchange sync. This change gives the concept one typed name and one table of rules before any new kind arrives.

## What Changes

- `IUser.type` becomes a closed union of persona kinds: `user`, `bot`, `app`.
- One code-defined policy table states, for each kind, the platform invariants that today live in scattered `type` checks: seat use, guest-count exclusion, interactive login, room-access bypass, presence when offline, autocomplete listing, admin deletion, "Pending" status, Exchange mailbox sync, service statistics and DM reactivation.
- Every server and client site that compares `type` with a literal reads the policy table instead.
- Model methods that filter by `type` take the list of kinds from their caller, as `docs/database-access.md` requires. Models do not import the policy.
- A lint rule bans new `type` literal comparisons outside the policy module and the models.
- The backfill of bots created over REST is designed. A person decides its seat effect before it runs; see design.md, Open Questions.
- The observable behavior of every existing kind stays the same. No API changes.

Out of scope, kept as follow-up changes in design.md, Follow-ups:

- admin-minted persona tokens and token-only login;
- webhooks bound to a persona;
- the `agent` kind with composite identity;
- app personas in the admin UI;
- a persona owner, and disabling a persona when its owner is deactivated.

## Capabilities

### New Capabilities

- `persona-kinds`: the kinds of user identity (human, bot, app) and the platform rules that differ by kind. These rules are seat use, login, room access, presence, listing, deletion, admin status display, mailbox sync and statistics.

### Modified Capabilities

None. No spec exists yet for these rules; this change records the current behavior as the `persona-kinds` capability.

## Impact

- `packages/core-typings`: `IUser.type` union, the policy table and its helpers.
- `packages/models`: `Users` methods that filter by `type` get a kinds parameter. These are `getActiveLocalUserCount`, `countActiveLocalGuests`, `countActiveUsersByService`, `findActiveByUserIds` and `findActiveByUsernameOrNameRegexWithExceptionsAndConditions`.
- `apps/meteor/server`: login validation, message, file and discussion room-access checks, admin user deletion, statistics, and the users autocomplete caller.
- `apps/meteor/ee/server`: license validation for kind changes (`validateUserRoles`) and the license consumers of the seat count.
- `ee/packages/presence`: the presence engine's service-user check.
- `packages/exchange`: the mailbox candidate query. It builds a raw filter today, so this work moves the filter into a model method.
- `apps/meteor/client`: the admin Users table "Pending" status.
- `packages/apps`: no change. The apps-engine `UserType` enum keeps its values and maps onto the union.
- Lint configuration: one new restricted-syntax rule.
