# Writing Playwright UI tests

Start with a sentence a user could verify. **When I dismiss a quote, the preview disappears
from the composer.** That sentence gives you the test name, the action to perform in the
browser and the result to assert. Use fixtures or the API for the state the user already has when the test begins.

## Choose what to exercise

Use a UI test when the risk involves what someone can see or do in the browser. Check
input combinations and business rules in unit or API tests when the browser adds no
new evidence. For the UI, choose cases where the user's experience changes.

| Behavior | Prepare through fixtures or REST | Exercise and verify in the browser |
| --- | --- | --- |
| Dismiss a quote | A channel and a message | Quote the message, see the preview, dismiss it and see it disappear. |
| Create a private channel | A signed-in user with permission | Choose **Private**, submit the form and verify the new room is private. |
| Filter a list | A matching item and a similar nonmatching item | Apply the filter and check which rows remain. |
| Receive a call | Two users who can call each other | Connect the recipient, place the call and check what the recipient sees. |

Keep dependent actions in one `test`. Use `test.step` to name meaningful stages of a
longer journey. Give independent outcomes separate tests so each can run first. Use
`test.describe` to group cases with the same setup.

## Example of a focused test

This example can live in a `.spec.ts` file in this directory. Import `test` and `expect`
from [the project's fixtures](./utils/test.ts) to get the API client, configured browser
fixtures and coverage hooks.

```ts
import { Users } from './fixtures/userStates';
import { HomeChannel } from './page-objects';
import { createTargetChannelAndReturnFullRoom, deleteChannel, sendMessage } from './utils';
import { expect, test } from './utils/test';

test.use({ storageState: Users.admin.state });

test('dismissing a quote removes its preview from the composer', async ({ api, page }) => {
	const { channel } = await createTargetChannelAndReturnFullRoom(api);
	if (!channel.name) {
		throw new Error('Quoting a message requires a named channel');
	}

	try {
		const home = new HomeChannel(page);
		const [id] = await Promise.all([sendMessage(api, channel._id, 'Can we ship on Friday?'), home.gotoChannel(channel.name)]);

		const message = home.content.getMessageById(id);
		await message.hover();
		await message.getByRole('button', { name: 'Quote', exact: true }).click();
		await expect(home.content.quotePreview).toBeVisible();

		await home.content.btnCancelQuotePreview.click();
		await expect(home.content.quotePreview).toBeHidden();
	} finally {
		await deleteChannel(api, channel.name);
	}
});
```

- **Overlap independent work.** Once the channel exists, sending the message and opening
  the room can finish in either order. If the behavior depends on receiving a live event,
  connect the listener before triggering it.
- **Act on the record you created.** The message ID identifies the right row even if
  another message arrives. Playwright waits for that row when it performs `hover()`.
- **Prove the transition.** A hidden preview alone could mean the quote never opened.
  Checking both states also tells you which action failed.
- **Own the cleanup.** The test deletes its channel even when an assertion fails.
  The fixture closes the browser context.

## Performance patterns

### Make setup cheap and specific

Start signed in with the [user fixture](./fixtures/userStates.ts) that has the role the
scenario requires. For a permission check, use a user subject to that restriction.
For a login test, start signed out and go through the login screen.

Use [setup helpers](#api-helpers-for-state-seeding) to create only what the test needs.
When you need both a room name and ID, keep the full room returned at creation. This saves
a lookup and gives the test a stable way to identify the room.

Move expensive, unchanged prerequisites into `beforeAll` when the group can safely share
them. A read-only directory can serve several searches. A test that empties the directory
needs its own data. Give each test its own message, thread or room whenever it changes
state that another case could observe.

### Open the right view once

On a fresh page, go directly to a known room with [`HomeChannel`](./page-objects/home-channel.ts).
Use `gotoChannel(name)` for a public channel, `gotoGroup(name)` for a private group or
`gotoDirect(username)` for a DM. A newly created room may reach the search index late.

On an open page, use the visible room link and verify the destination before interacting.
If the test covers search, preview, joining a room or a redirect, keep that path in the test.

### Keep isolation by default

A fresh context per test keeps cookies, local storage and permissions separate. Start
there. If loading the app repeatedly dominates a small group of sequential cases, consider
[`useSerialPage`](./utils/test.ts) only when all cases use the same account and can start
from the same view.

1. Create shared prerequisites in `beforeAll`, then register `useSerialPage` inside the
   smallest matching `test.describe`. Its callback opens the starting view once.
2. Use the group's `page` fixture and `page.context()` for that page's tabs or permissions.
   The helper manages coverage and closes its context.
3. Reset the view between cases. Close panels, clear filters and restore the viewport
   and permissions. Run each case alone and with its neighbors.

If a case changes a remembered preference, a new tab still inherits it. Use a fresh
context when the next case depends on defaults. Keep separate contexts for different
users and for tests of login, logout or session persistence.

Avoid making a file `.serial` to speed it up. A failure skips later cases and a retry
repeats the whole group. See [thread actions](./threads.spec.ts) for an example of sharing
a page while giving each case a fresh parent message.

## Assertions and waiting

Ask **could this assertion pass before the action takes effect?** If so, identify a
change that distinguishes the new screen from the old one.

| Situation | What to wait for |
| --- | --- |
| An item was deleted | See the specific item before deletion. After confirming, check that it disappears from the same list. |
| A user lacks a permission | Wait for the correct room and its menu to open before checking that an action is absent. |
| A redirect finished | Check the destination URL when it matters, then a control unique to that screen. |
| An event should be silent | Wait for evidence that the recipient processed the event, such as a new call message, before checking that no notification appeared. |

Use Playwright's retrying assertions, such as `await expect(button).toBeEnabled()`.
A single call to `isEnabled()` captures a moment and can race a render. Let actions like
`click()` wait for their target unless readiness itself is part of the behavior.

Choose an expected result independently of the implementation. For example, check a
rendered date against a known display value. Calling the same formatter as the UI would
let the same bug produce both values.

### Lists that update in place

A debounced search can leave old rows visible until new results arrive. Start with a
row that should remain and one that should disappear. Wait for a result unique to the
new query or use [`Table.waitForSettled()`](./page-objects/fragments/table.ts) when
the table exposes `aria-busy` throughout the update. Then check both rows. When starting
from an empty state, wait for a matching result before acting on it.

If users have no way to tell when the list is ready, expose a busy state that covers
the debounce and the fetch. When a UI change is out of scope, register a response wait
before the action, then assert the rendered result. Leave a `TODO` in the page object
naming the missing UI signal. Fixed delays waste time on fast runs and fail on slow ones.

## Page objects and locators

Keep the scenario and its expected outcome in the spec. Put reusable controls, navigation
and readiness checks in [page objects](./page-objects/). Look for an existing fragment
before adding one.

- Scope a locator to the relevant dialog, row or message, then select by role and accessible
  name. Use `exact: true` when **Save** and **Save changes** could both match.
- Use `getByLabel()` for a labeled input and `getByText()` for visible content. Use
  `filter({ has: ... })` to identify a row by a child control. For a styled checkbox,
  click the visible label and assert the checked state on the input.
- Avoid CSS classes, DOM ancestry, test IDs and positional selectors. If a control lacks
  an accessible name, fix its label. Use the existing locator prefixes `btn`, `link`,
  `input`, `select`, `checkbox` and `text` when adding controls.

### Navigation and readiness

A page object's `goto()` should return when the user can start the next action. The
document can load well before the app renders. Put the wait in one place so callers
can go straight to the interaction.

- For an admin, account or omnichannel screen, extend `Admin`, `Account` or
  `OmnichannelAdmin`. Set the route and use the exact heading from the
  [English translations](../../../../packages/i18n/src/locales/en.i18n.json).
- For other routes, extend [`RoutedPage`](./page-objects/routed-page.ts) and implement
  `waitForReady()`. Choose a signal specific to the screen, such as a usable search box.
  Use `navigateTo(route, until)` for another route on the same page and
  `gotoExpecting(until)` when the destination differs, such as an upsell dialog on CE.
- Use raw `page.goto()` for external or dynamically derived URLs, or when the test must
  observe navigation before the route settles. For slow app startup with measurable
  polling delays, [`waitForApp`](./utils/test.ts) can check visibility more frequently.
  Keep the existing timeout budget and verify any additional state the action needs.

## Cleanup after tests

Match cleanup to the lifetime of the data. Use `try/finally` or `afterEach` for test
resources and `afterAll` for group resources. Close any extra browser contexts you open.
Restore changed preferences, role assignments and workspace settings even after a failed
assertion. Register [`preserveSettings`](./utils/preserveSettings.ts) before the hooks that
change settings so the group restores the original values.

## Running tests

From `apps/meteor`, start the app with `TEST_MODE=true yarn dev`. In another terminal
in the same directory, run one case, then its file.

```sh
yarn test:e2e ./tests/e2e/quote-messages.spec.ts -g 'should cancel quote preview'
yarn test:e2e ./tests/e2e/quote-messages.spec.ts
```

Use `PWDEBUG=1` to step through a case, `BASE_URL` to target another instance and
`yarn test:e2e` to run the full suite. See the [Playwright documentation](https://playwright.dev/docs/intro).

Before submitting, check that the case fails if the behavior breaks and passes in
isolation and with its neighbors. When optimizing, compare repeated runs under the same
conditions. Include setup and cleanup time and check that assertions, skips and retries
still account for the same behavior.

## API helpers for state seeding

Import these helpers from [`./utils`](./utils/index.ts), except `sendMessageFromUser`,
which comes from [`./utils/sendMessage`](./utils/sendMessage.ts).

| Intent                               | Helper                                                    | REST endpoint             |
| ------------------------------------ | --------------------------------------------------------- | ------------------------- |
| Create public channel                | `createTargetChannel(api)`                                | `/channels.create`        |
| Create public channel (full room)    | `createTargetChannelAndReturnFullRoom(api)`               | `/channels.create`        |
| Create private channel               | `createTargetPrivateChannel(api)`                         | `/groups.create`          |
| Create private group (full room)     | `createTargetGroupAndReturnFullRoom(api)`                 | `/groups.create`          |
| Create team                          | `createTargetTeam(api)`                                   | `/teams.create`           |
| Create discussion (fresh parent)     | `createTargetDiscussion(api)`                             | `/rooms.createDiscussion` |
| Create discussion on existing msg    | `createDiscussion(api, parentRoomId, parentMsgId, name)`  | `/rooms.createDiscussion` |
| Create DM room (get id back)         | `createDirectMessageRoom(api, username)`                  | `/im.create`              |
| Send message to a room               | `sendMessage(api, roomId, msg)`                           | `/chat.sendMessage`       |
| Send message inside a thread         | `sendMessage(api, roomId, msg, parentMsgId)`              | `/chat.sendMessage`       |
| Send message as a specific user      | `sendMessageFromUser(request, user, rid, msg)`            | `/chat.postMessage`       |
| Delete channel (by name)             | `deleteChannel(api, roomName)`                            | `/channels.delete`        |
| Delete room (by id)                  | `deleteRoom(api, roomId)`                                 | `/rooms.delete`           |
| Delete team                          | `deleteTeam(api, teamName)`                               | `/teams.delete`           |

Add missing helpers under `utils/` and re-export them from `utils/index.ts` so other specs can reuse them.

## Run a CI shard locally

CI groups whole files into path ranges based on recent CE and EE runtimes. To reproduce a shard, check out the same revision and use the fraction in the job name.
For example, to run shard 3 of 5 against an Enterprise test server, run this from `apps/meteor`.

```sh
$ IS_EE=true E2E_SHARD=3 E2E_TOTAL_SHARD=5 yarn test:e2e
```

For Community Edition, leave `IS_EE` unset. Append `--list` to inspect the selected tests without launching a browser.
