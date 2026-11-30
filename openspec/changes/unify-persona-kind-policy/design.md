# Design

## Context

See proposal.md, Why. The rules this change must preserve are in `specs/persona-kinds/spec.md`.

The current state that shapes the approach:

- `IUser.type` is `string` (`packages/core-typings/src/IUser.ts:214`). The stored values are `user`, `bot` and `app`.
  - `insertUser` defaults to `user` (`server/lib/auth/insertUser.ts:211`).
  - Apps create `app` users (`packages/apps/src/server/AppManager.ts:1189`). Apps and the Slack importers create `bot` users. `rocket.cat` is a `bot` (`server/startup/initialData.ts:141`).
  - `visitor` appears only in guards (`server/lib/auth/startup.js:58`, `insertUser.ts:154`, `insertUser.ts:249`) and in a test.
- `users.create` over REST cannot set `type`. A bot created in Admin > Users is a `user` with the `bot` role, so it consumes a seat.
- About 20 production sites compare `type` with a literal. Five `Users` model methods hard-code kind lists in their filters (`packages/models/src/models/Users.ts:1100`, `:2816`, `:2826`, `:3457`, `:3476`). `packages/exchange/src/sync/resolveMailboxes.ts:12` builds its own filter and passes it to `Users.findActive`.
- The presence engine is the one site that also reads the `bot` role as an identity signal (`ee/packages/presence/src/lib/presenceEngine.ts:240`).
- `docs/database-access.md`: a model holds no business logic, and a caller computes domain values and passes them in.

## Goals / Non-Goals

**Goals:**

- One closed type for the kinds, so a new kind fails the build until every rule has a value for it.
- One place that states the rules per kind, readable by the server, the EE presence service, the Exchange package and the client.
- No observable behavior change for any existing user.

**Non-Goals:**

- Changing who consumes a seat, who can log in, or any other rule value. The REST-bot backfill is designed here but waits for a person's decision (see Open Questions).
- Changing roles, permissions or the Apps-Engine permission model. Authority stays in roles and permissions.
- New UI, a persona owner, persona tokens or an `agent` kind. See Follow-ups.
- The `bot` role as an omnichannel routing signal (`Users.getNextBotAgent` and related). Routing is authority, not kind.
- `message.bot` and the "Bot" badge.

## Decisions

### D1. Keep the `type` field and close its type

`IUser.type` becomes `PersonaKind = 'user' | 'bot' | 'app'`. The field name, the stored values and the `{ type: 1 }` index stay the same, so no data migration is needed.

- **Alternative: a new `persona` sub-document.** It needs a migration and a dual read period, and it gains nothing until owners or credentials exist. Defer it to the follow-ups that add those fields.
- **Alternative: a separate `personas` collection.** It needs joins on hot paths: login, send, presence. GitLab keeps `user_type` on the user row for the same reason.

Stored data can still hold values outside the union, such as legacy data or a direct database write. The policy lookup falls back to the `user` row for any unknown value. That matches today's queries, which exclude only listed kinds.

### D2. A static policy table, not a policy engine

The policy is a `Record<PersonaKind, PersonaPolicy>`, declared with `satisfies` so that a missing kind or a missing key fails the build. Two helpers read it:

- `policyOf(user)` for in-memory checks.
- `kindsWhere(key, value)` to derive the list of kinds that a model method takes.

Each key mirrors one requirement in the spec. Each value encodes today's behavior, so the table is a refactor:

| Key | `user` | `bot` | `app` |
|---|---|---|---|
| `consumesSeat` | yes | no | no |
| `countsAsGuest` | yes | yes | no |
| `interactiveLogin` | yes | yes | no |
| `bypassesRoomMembership` | no | no | yes |
| `keepsStatusWithoutConnection` | no | yes | yes |
| `listedInAutocomplete` | yes | yes | no |
| `deletableByAdmin` | yes | yes | no |
| `shownAsPending` | yes | no | no |
| `syncsMailbox` | yes | no | no |
| `countedInServiceStatistics` | yes | yes | no |
| `reactivatesDirectMessages` | yes | yes | no |

Alternatives considered:

- CASL, Casbin, Cedar, OPA, Oso and OpenFGA.
  - Only CASL turns rules into Mongo filters, and it would add a second authority model beside the in-house RBAC.
  - Oso's open-source library is archived.
  - OPA and OpenFGA need a separate service.
  - The rules here are a fixed matrix over three values, which a table states completely.
- GitLab's `HasUserType` (grouping constants plus scopes per kind) is the closest precedent for this approach.

### D3. The table lives in `packages/core-typings`

The server, `ee/packages/presence`, `packages/exchange`, `packages/models` callers and the client all depend on `core-typings`. The package already holds pure guards over `IUser`, such as `isUserFederated` and `isOAuthUser`.

- **Alternative: a new package.** That adds a package for about 60 lines.
- **Alternative: `apps/meteor/lib`.** `ee/packages/presence` and `packages/exchange` cannot import it.

### D4. Model methods take kinds, the caller derives them

Every model method that filters by kind gets a `kinds` parameter, or an `excludeKinds` parameter where the filter excludes kinds. The callers pass `kindsWhere(...)`. For example, the license code calls `Users.getActiveLocalUserCount({ seatlessKinds: kindsWhere('consumesSeat', false) })`.

Each method keeps its current form: `$in` for the methods that list included kinds, and `$nin` for the methods that list excluded kinds. Stored values outside the union therefore match exactly as they do today. This follows `docs/database-access.md`: the filter stays in the model, and the model never imports the policy. The Exchange query moves into a new named model method with the same parameter.

**Alternative: models import the policy table.** That puts business rules in the model, which the database-access rules forbid.

### D5. Presence keeps the `bot`-role check outside the table

The table is keyed by kind only. Today's presence check also matches a `user` that holds the `bot` role, so the presence site reads `policyOf(user).keepsStatusWithoutConnection || roles.includes('bot')`. A code comment ties the role check to the backfill in Open Questions. After a backfill, the role check can go.

### D6. A lint rule stops new literal comparisons

A custom rule in `packages/lint-config/rules`, next to `render-element-spread.js`, reports two patterns outside `core-typings` and `packages/models`:

- `.type === '<kind>'` and `.type !== '<kind>'` on a user;
- `type: { $in | $nin: [...] }` with kind literals.

Matching only on the `type` property name gives false positives: rooms, messages and integrations all have a `type`. Each false positive takes an `oxlint-disable-next-line` with its reason. The rule runs as an error in `apps/meteor/server`, `apps/meteor/ee/server` and `ee/packages`, and as a warning elsewhere until those sites are fixed.

**Alternative: no rule.** The closed union catches a misspelled literal, but not a new hard-coded list such as `$in: ['user', 'bot']`.

### D7. The input type of `insertUser` keeps `visitor`

`insertUser` and the login validator guard on `type === 'visitor'`. `visitor` is not a stored kind, so the union does not include it. Instead, the input type of `insertUser` widens to `PersonaKind | 'visitor'`, and the guards stay. A task confirms that no production caller passes `visitor`. If none does, a separate commit removes the guards.

## Risks / Trade-offs

- **The seat count drifts during the refactor.** A wrong `kindsWhere` call changes billing.
  → Mitigation: a unit test pins each model method's filter against a fixture of all three kinds plus an unknown kind. A test also compares `getActiveLocalUserCount` before and after on the same fixture.
- **Behavior may depend on undocumented sites.** Sites outside the explorer's grep could be missed, such as JS files or string building.
  → Mitigation: the lint rule surfaces them, and the closed union turns literal comparisons with unknown values into type errors.
- **Lint false positives** on other entities' `type` fields add noise.
  → Mitigation: limit the error scope to server code, and restrict the rule to the user kind literals `user`, `bot` and `app`.
- **The Apps-Engine codec** maps unknown values by upper-casing them (`server/modules/apps/converters/codecs/enums.ts:38`).
  → Mitigation: no change. The union narrows only the TypeScript side, and the codec keeps its fallback for stored data.

## Migration Plan

- **The type refactor (task groups 1–4):** no data migration and no setting. It ships as one pull request, or as one enabling pull request per package if the diff is large. Rollback is a revert.
- **The backfill (task group 5):** it waits for the decision in Open Questions. When approved, it runs as a numbered server migration that sets `type: 'bot'` on users of kind `user` that hold the `bot` role. These are the REST-created bots and the Slack bridge users (`server/bridges/slack/RocketAdapter.ts:391`).
  - The migration logs the number of users it changed and the seat count before and after.
  - Rollback is a reverse migration over the logged ids, kept in a dedicated collection.
  - Its user-visible effects: those users stop consuming seats, they stop showing as "Pending", and the Exchange sync drops them.

## Open Questions

- **Seat effect of the REST-bot backfill.** A person must decide this, so it is not deferred by design: the user left it open on 2026-11-30. It decides whether task group 5 runs at all. It touches product and licensing, and the open question is who owns that decision. If the answer is "keep seats", group 5 is dropped and D5's role check stays.

## Follow-ups

These are separate changes, kept from the exploration on 2026-11-30.

1. **Persona owner and offboarding.**
   - Add `ownerId` for `bot` and `agent` personas.
   - **Decided on 2026-11-30:** when the owner is deactivated, the persona is disabled. An admin re-enables it or reassigns the owner. This is the Mattermost model, and it matches OWASP NHI1.
   - `rocket.cat` and app users need a system owner or the app as owner.
2. **Admin-minted persona tokens and token-only login.**
   - Admins issue expiring tokens for a persona. Today PATs are self-service only, and the `bot` role lacks `create-personal-access-tokens`.
   - Then `interactiveLogin` becomes `no` for every seat-free kind, which follows OWASP NHI10 and closes the free-seat-for-a-human hole. This breaks Hubot-style password bots, so it needs a migration path.
   - The license check for kind changes becomes: moving to a seat-free kind needs a `manage-personas` permission and removes the password.
3. **Webhooks bound to a persona.**
   - Incoming and outgoing integrations reference a persona instead of a username plus per-integration alias, avatar and emoji overrides.
   - The form offers "new persona", following OWASP NHI9: one persona per integration.
4. **The `agent` kind with a composite identity.**
   - Add `agent` to the union, which makes every table row require a value.
   - An agent acting for a user passes a check only if both the agent's roles and the user allow it, including room access. This is the GitLab Duo composite-identity approach and RFC 8693's `act` claim.
   - Bind MCP and OAuth agent tokens to one audience (RFC 8707). Revisit `OAuth2_Allow_Dynamic_Client_Registration`, because the MCP authorization draft deprecates dynamic client registration.
   - Whether agents consume seats may depend on the license plan. If so, `consumesSeat` becomes a function of the kind and the license.
5. **Admin UX.**
   - An Admin > Integrations hub with Personas, Webhooks, OAuth clients (renamed from "Third_party_login") and an Apps link.
   - Each persona page has tabs: Profile, Access, Credentials, Connections and Activity.
   - Remove the hubot "Bots" tab and the "Settings > Bots" group.
   - Decide what happens to the deprecated Zapier embed for workspaces that still have the `zapier` OAuth app.
6. **App personas in the UI.** Show the app user on the app details page.
7. **Side findings to triage separately:**
   - The apps message bridge sends with any `message.u._id` without a `message-impersonate` check (`server/modules/apps/bridges/messages.ts:29`).
   - An incoming-webhook script can replace the acting user after the impersonation check (`server/api/webhooks.ts:286`).
   - OAuth access tokens still work after their client is deactivated (`server/lib/auth/oauth2-server/oauth2-server.ts:30`).
   - Outgoing integration history stores the integration token.
