# Tasks

Groups 1–4 are one behavior-preserving refactor (design.md, D1–D7). Each group is its own commit or set of commits. Group 5 is blocked on a person's decision.

## 1. Typed kind and policy table

- [ ] 1.1 In `packages/core-typings/src/IUser.ts`, add `PersonaKind = 'user' | 'bot' | 'app'` and type `IUser.type` with it. Verify that `yarn workspace @rocket.chat/core-typings typecheck` passes.
- [ ] 1.2 Add the policy table from design.md D2, declared with `satisfies Record<PersonaKind, PersonaPolicy>`, plus `policyOf` and `kindsWhere`, and export them from the package index. Verify that a `src/**/*.test.ts` test asserts every row in the D2 table and the `user` fallback for an unknown or missing value. Run it with `yarn workspace @rocket.chat/core-typings testunit`.
- [ ] 1.3 Confirm with a repo-wide search that no production caller passes `type: 'visitor'` to `insertUser`, and record the result in the commit message. Widen the input type of `insertUser` to `PersonaKind | 'visitor'` (D7). Verify that `apps/meteor/server/lib/auth/insertUser.test.ts` passes.
- [ ] 1.4 Fix the compile errors that the union surfaces across the monorepo, without changing behavior. Verify that `yarn typecheck` passes at the root.

## 2. Model methods take kinds

- [ ] 2.1 Add a kinds parameter, keeping each method's current `$in` or `$nin` form (D4), to these `Users` methods:
  - `getActiveLocalUserCount`
  - `countActiveLocalGuests`
  - `countActiveUsersByService`
  - `findActiveByUserIds`
  - `findActiveByUsernameOrNameRegexWithExceptionsAndConditions`

  Verify that a new `packages/models/src/models/Users.spec.ts` pins each filter for a fixture of `user`, `bot`, `app` and an unknown value.
- [ ] 2.2 Add a named `Users` method for the Exchange mailbox candidates, and replace the raw filter in `packages/exchange/src/sync/resolveMailboxes.ts`. Verify that `yarn workspace @rocket.chat/exchange test` passes.
- [ ] 2.3 Update every caller of the methods in 2.1 and 2.2 to pass a list derived with `kindsWhere`. This includes the license startup, the cloud registration, the statistics, the seats link, the apps cron and REST, the users autocomplete, the sessions API and `setUserActiveStatus`. Verify that `yarn typecheck` passes and that a search finds no caller left without the argument.
- [ ] 2.4 Verify that the seat count is unchanged: a test runs `getActiveLocalUserCount` with the derived kinds on the 2.1 fixture and asserts the same number as the pre-refactor filter.

## 3. In-memory checks read the policy

- [ ] 3.1 Login validator (`server/lib/auth/startup.js`): reject when `interactiveLogin` is false, and keep the same error code. Verify with a unit or API test that an app-user login fails with `error-app-user-is-not-allowed-to-login` and a bot login succeeds.
- [ ] 3.2 Room-membership bypass: read `bypassesRoomMembership` in these files:
  - `server/lib/authorization/canSendMessage.ts`
  - `server/meteor-methods/messages/sendFileMessage.ts`
  - `server/meteor-methods/messages/createDiscussion.ts`
  - `server/lib/media/file-upload/lib/FileUpload.ts`

  Verify that the existing tests for these paths pass, and add a `canSendMessage` test for an app sender without a subscription.
- [ ] 3.3 Admin deletion (`server/meteor-methods/users/deleteUser.ts`): read `deletableByAdmin`, keeping `error-cannot-delete-app-user`. Verify with a test for an app-user deletion.
- [ ] 3.4 License kind change (`ee/server/lib/authorization/validateUserRoles.ts`): derive "special type" from `consumesSeat`. Verify with unit tests for the spec scenarios "A bot-kind user is created" and "A bot becomes a human user at the limit".
- [ ] 3.5 Statistics (`server/lib/statistics/lib/statistics.ts`): count `appUsers` through a named model method instead of the raw `countDocuments({ type: 'app' })`. Verify that the statistics test, or a new one, reports `appUsers`.
- [ ] 3.6 Presence (`ee/packages/presence/src/lib/presenceEngine.ts`): use `policyOf(user).keepsStatusWithoutConnection || roles.includes('bot')`, with a one-line comment linking the role check to the backfill (D5). Verify that `yarn workspace @rocket.chat/presence test` passes, with cases for `bot`, `app`, a `user` with the `bot` role and a plain `user`.
- [ ] 3.7 Admin Users table (`client/views/admin/users/UsersTable/UsersTableRow.tsx`): read `shownAsPending`. Verify with a component test that a `bot` that never logged in is not shown as "Pending".

## 4. Guardrail and documentation

- [ ] 4.1 Add a custom lint rule in `packages/lint-config/rules` that reports user `type` literal comparisons and kind-literal `$in`/`$nin` lists outside `core-typings` and `packages/models` (D6). Verify with `packages/lint-config/test/<rule>.test.js` via `yarn workspace @rocket.chat/lint-config testunit`.
- [ ] 4.2 Enable the rule as an error for `apps/meteor/server`, `apps/meteor/ee/server` and `ee/packages`, and as a warning elsewhere. Add an `oxlint-disable-next-line` with its reason for each false positive. Verify that `yarn lint` reports no errors and no new warnings.
- [ ] 4.3 Write `docs/features/persona-kinds.md`. It covers what a kind is, the rule table, how a model method takes kinds, how to add a kind, and why the `bot` role still matters for presence. Link it from the root `CLAUDE.md` documentation index. Verify that the doc's links resolve.

## 5. REST-bot backfill (blocked: seat decision in design.md, Open Questions)

- [ ] 5.1 Get a person's decision on the seat effect and record it in design.md. If the answer is "keep seats", mark 5.2–5.4 as dropped and stop.
- [ ] 5.2 Add a migration in `server/startup/migrations` that sets `type: 'bot'` on users of kind `user` with the `bot` role. It logs the changed ids and the seat count before and after. Verify on a fixture database that the counts match the expected delta.
- [ ] 5.3 Add the reverse migration path over the logged ids. Verify that a round trip restores the original `type` values.
- [ ] 5.4 Remove the `bot`-role check from presence (3.6), and update the doc from 4.3. Verify that the presence tests from 3.6 still pass with the role case moved to a `bot`-kind fixture.

## 6. Integration check

- [ ] 6.1 Run `yarn typecheck`, `yarn lint` and the unit tests of `core-typings`, `models`, `exchange`, `presence`, `lint-config` and `apps/meteor` (server). Verify that all pass.
- [ ] 6.2 Run the Playwright suites that cover license seats, user administration and apps (`apps/meteor/tests/e2e`). Verify that no test changes behavior or needs a changed expectation.

## Workflow follow-up

- Open the draft pull request only after a person confirms; its body carries the definition from proposal.md and the open gap from design.md.
- Archive the change after review and merge.
- Start the follow-up changes from design.md, Follow-ups, in their listed order.
