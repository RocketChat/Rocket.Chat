# E2E Testing with Playwright

## Running tests
The application must be started with `TEST_MODE=true`

```sh
$ TEST_MODE=true yarn dev
```

Then we can run a single suite with

```sh
$ yarn test:e2e ./tests/e2e/administration.spec.ts
```

Or all the tests with

```sh
$ yarn test:e2e
```

We can also provide some env vars to `test:e2e` script:
- `BASE_URL=<any_url>` Run the tests to the given url
- `PWDEBUG=1` Control the test execution

## Page Objects
- Any locator name must start with of one the following prefixes: `btn`, `link`, `input`, `select`, `checkbox`, `text`

## Important links
- [playwright docs](https://playwright.dev/docs/intro)

## Assertions and waiting

- Prefer Playwright web-first assertions such as `toBeVisible()` and `toHaveText()`. They retry until the expected condition is met.
- Use Playwright's `expect` matchers instead of Node-style `assert` statements.
- Rely on Playwright's built-in auto-waiting whenever possible.
- When an explicit wait is necessary, wait for something the user can perceive: an element, `aria-busy` clearing, `page.waitForURL()`.
- `page.waitForResponse()` and `page.waitForRequest()` are a last resort. If the test needs the network to know the screen is ready, a screen reader can't tell either - see [Lists that update in place](#lists-that-update-in-place).
- Prefer waiting for observable conditions over fixed delays. If a fixed delay is unavoidable, document why no observable condition can be awaited.

```ts
 await expect(anyElement).toBeVisible();
 ```

For a slow app start or redirect, wait for the destination URL when it matters, then for a control
unique to that screen. If Playwright's retry intervals add measurable delay, use
[`waitForApp(locator, 5_000)`](./utils/test.ts) for the visibility check, as in
[the auth page objects](./page-objects/auth.ts). Keep the existing timeout budget.
Visibility alone can't tell you whether a list has finished updating.

### Lists that update in place

A search, a sort or a tab switch leaves the old rows on screen until the new ones arrive, and a debounced search box
waits before it even asks the server. An assertion that already holds on the old rows passes at once, and the next
action races the update: a menu opened on a row closes when the list re-renders, a click lands on a row that is about
to go away.

- Assert something that only holds once the list has changed, or wait for the list's `aria-busy` to clear -
  `Table.waitForSettled()` does that. An empty state has no busy signal, so after a search that starts from
  "No results", assert the new rows too.
- If the list has no busy state, give it one: `aria-busy` while the search params and the request haven't caught up,
  e.g. `params !== debouncedParams || isFetching`. Assistive technology needs the same signal.
- If the UI fix is out of scope, wait for the response, then assert something only the new rows satisfy, and leave a
  `TODO` in the page object naming the component that lacks the signal.

# Playwright Locator Best Practices

## Preferred locator types:

### 1. By role `.getByRole()`:
This is the most recommended locator type. 
- It ensures our element is accessible to screen readers and other assistive technologies.
- It ensures that the element is uniquely identifiable.
- It's recommended to use the `exact` option to ensure that the locator doesn't match any other element with the same role


```ts
await page.getByRole('button', { name: 'Save', exact: true });

// Without the `exact` option, Playwright would match buttons with 'Save' and 'Save changes' labels.
```


### 2. By text `.getByText()` or `.getByLabel()`:
- Use this when locating by role is not possible or not sufficient.
- Be sure to restrict the scope of the locator to the element you are looking for.

### 3. Locator with `has`:
Our input elements hide the native input and render a custom component.

To target the input and trigger changes, you should locate the label that wraps the input and use the `has` locator.
```ts
page.locator('label', { has: this.page.getByRole('checkbox', { name: 'Private' }) });
```

## Locator types to avoid (at all costs):
If you are not able to find the element by role, label or text, it's a sign that the element is not accessible to the user.
The component should be refactored to allow a more accessible locator.
### 1. By `data-qa-id` or testId `.getByTestId()`:
```ts
// DON'T ❌ 
page.locator('[data-qa-id="menu-more-actions"]'); 

// DO ✅
page.getByRole('menu', {name: 'More actions', exact: true }); 
```

### 2. By elements and class names `.locator('div.class-name')`:
The HTML structure and/or class names can easily change over time, so it's better to use the locator by role and name.

```ts
// DON'T ❌
page.locator('#modal-root .rcx-button-group--align-end .rcx-button--primary');

// #modal-root was used to locate the injected portal element for the modal.
// This can be better located by role 'dialog' and making sure the modal has the proper name attribute.

// DO ✅
page.getByRole('dialog', name: 'Modal name example').getByRole('button', { name: 'Confirm', exact: true });
```

### 3. By position:
Using `nth-child` or similar selectors is not recommended as it can easily change.
It's a fragile locator and it's hard to maintain.

### 4. Parent/Child relationships: 
A change in the DOM structure can break the test.

## Use our page-objects:
> apps/meteor/tests/e2e/page-objects
- page-objects are a great way to reuse locators across tests using `getters` and `methods`.
- They make it easier to write tests that are more readable and maintainable.
- Always make sure to use the most restricted scope possible - not the whole page to avoid multiple matches.
- Page objects own navigation - see [Navigation](#navigation-goto-owns-the-wait).

If you are writing a new test, make sure to look at the existing page-objects to see if there is a suitable one for your use case.

If not, evaluate if creating a reusable getter/method is worth it and create the ones you need in the respective context.

E.g.:
Writing a new test for a sidebar behavior.
- check `apps/meteor/tests/e2e/page-objects/fragments/sidebar.ts` if the fragments you need are already there.
- If not, create new getters and/or methods in this file.

Usage example:

```ts
// apps/meteor/tests/e2e/page-objects/fragments/sidebar.ts
// ...

	get sidebar(): Locator {
		return this.page.getByRole('navigation', { name: 'sidebar' });
	}

	get channelsList(): Locator {
		return this.sidebar.getByRole('list', { name: 'Channels' });
	}

  // Restricted scope: inside navigation > sidebar > list named Channels > link with name
	getSearchRoomByName(name: string) {
		return this.channelsList.getByRole('link', { name });
	}
```

```ts
// test.spec.ts

  test('should display sidebar items', async ({ page }) => {
      poHomeChannel = new HomeChannel(page);
      await poHomeChannel.goto();
      const targetChannel = 'channel-test';

      await expect(poHomeChannel.sidebar.getSearchRoomByName(targetChannel)).toBeVisible();
  });
```

## Navigation: `goto()` owns the wait

`page.goto()` resolves as soon as the document loads, long before the SPA has rendered - the next
locator then races the app. So page objects own navigation: `goto()` navigates *and* waits.

```ts
poAdminUsers = new AdminUsers(page);
await poAdminUsers.goto(); // the next line can act on the page
```

Never call `page.goto()` from a test. If the page you need has no page object, add one - under
`Admin`, `Account` or `OmnichannelAdmin` it is usually two lines:

```ts
export class AdminThirdPartyLogin extends Admin {
	protected readonly route = AdminSectionsHref.thirdPartyLogin;

	protected readonly title = 'Third-party login';
}
```

`title` is the page's heading, matched with `exact: true` - copy it from
`packages/i18n/src/locales/en.i18n.json` rather than guessing the casing. It also scopes
`pageContent`, the `main` region to hang the page's other locators off.

Anything else extends `RoutedPage` directly and implements `waitForReady()`. Override it when the
heading is not enough - `AdminUsers` waits for its search box, `OmnichannelAdmin` for its table.

Two more hooks:

- `gotoExpecting(until)` - the route settles on something else, e.g. an upsell dialog on CE.
- `navigateTo(route, until?)` - build extra `gotoSomething()` methods when a page object owns more
  than one route (`gotoGeneral()`, `gotoChannel(name)`). `until` takes a `Locator` or an async waiter.

Auth screens (`Login`, `Registration`, `Authenticated`) take the url to navigate to, since an
anonymous visitor asking for `/home` lands somewhere else.

A raw `page.goto()` is still right for external urls, urls derived from `page.url()`, and tests that
must not wait for the route to settle.

## Cleanup after tests

- Delete users, rooms and messages created for the test. Pair per-test setup with `afterEach` and group setup with `afterAll`.
- Call [`preserveSettings`](./utils/preserveSettings.ts) inside the group **before** registering hooks that change workspace settings. It restores the values the workspace had when the group started. Restore any user preferences and role assignments you change, too.
- Close extra browser contexts you open, including their popups. Use `try/finally` or a teardown hook so cleanup still runs after a failed assertion. Let the fixture close the pages it owns.

## General recommendations

### Use descriptive test names

Test names should clearly describe the behavior and expected outcome being verified.

### Use `test.describe` for grouping tests
It can be used to group related tests into a test suite. It provides a way to organize tests logically and improve the readability and maintainability of your test code.
```ts
test.describe('Feature Test', () => {
  test('should display the feature heading after navigation', async ({ api}) => {
    // do some tests
  });
});
```

### Use `test.step` for grouping steps
Enhances test readability and provides more detailed information in test reports
```ts
test.describe('Feature Test', () => {
  test('should display the feature heading after navigation', async ({ page }) => {
    await test.step('open the feature page', async () => {
      const poFeature = new FeaturePage(page);
      await poFeature.goto();
      await expect(page.getByRole('heading', { name: 'Feature' })).toBeVisible();
    });
  });
});
```

### Keep serial groups small

Prefer independent tests. Use `test.step` for dependent actions in one user journey.
In a serial group, one failure skips later cases and a retry repeats the whole group.
Avoid making a whole file serial to save setup time.

## Performance patterns

Start with the slowest spec on the slowest shard. Check whether time goes into app startup,
test setup, user interactions or teardown before choosing a change.

### Seed prerequisites through the API

Keep the interaction under test in the browser. For example, create the parent message with
`sendMessage(api, roomId, text)` and click **Reply in thread** in the UI. Use the returned ID
with `content.getMessageById(id)` so an earlier message can't satisfy the assertion.
When testing message creation itself, send through the composer.

Run independent work together. In [message actions](./message-actions.spec.ts), the room already exists,
so the browser can open it while the API seeds the message. Wait for that message before acting.
Keep dependent steps in order. In [the quiet-call test](./video-conference-call-window.spec.ts),
the callee connects before the caller starts the call. The test waits for the callee to receive
one more call message before checking that nothing rang. A negative assertion alone could pass
while the client was still loading.

### Reuse a page only where the starting state is clear

Playwright normally gives each test a fresh context, even in a serial group. If several cases
in an existing sequential flow repeatedly load the same app as the same user, scope
[`useSerialPage`](./utils/test.ts) to the smallest matching `test.describe` block.

- Register the hooks that create the room or change initial settings before calling `useSerialPage`. The helper opens the page once per group in each worker.
- Use the `page` fixture for the shared page. It starts with the configured `storageState`. For permissions or extra tabs, use `page.context()`. The separate `context` fixture does not own the shared page.
- Give each case fresh data and a known starting view. Close open panels and restore viewport and permission changes. Run each case alone and in sequence. See [thread actions](./threads.spec.ts).
- Keep fresh contexts for different users, login and logout flows, or tests that depend on browser defaults. A new tab in the same context still shares local storage.

`useSerialPage` closes the context and, when `E2E_COVERAGE` is enabled, collects coverage from the first
navigation through teardown. Creating a context by hand can bypass that setup. The [coverage helper](./utils/coverage.ts)
reuses Istanbul metadata for matching file hashes. Each page still reports its own execution counts.

The quiet-call case also illustrates where to stop sharing. It unchecks **Ring people**.
The browser remembers that choice after the call window closes. Sharing the caller's context
made the next case fail to ring. The ringing group now starts with a fresh context and checks
the default before calling.

### Open known rooms directly

On a fresh page, use `gotoChannel(name)`, `gotoGroup(name)` or `gotoDirect(username)` on
[`HomeChannel`](./page-objects/home-channel.ts). These methods wait for the room and avoid
racing the search index after creating it. On an already open page, use a visible room link and
check the destination URL or room identity before asserting its contents. Keep search, preview
and join flows intact when they are the behavior under test.

## API helpers for state seeding

Prefer these helpers in `beforeAll` / `beforeEach` and in setup `test.step`s. All live under `apps/meteor/tests/e2e/utils/`.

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

If the helper you need is missing, add it under `utils/` and re-export it from `utils/index.ts` rather than inlining the REST call in the spec.

## Example of a scoped shared page

These cases share the signed-in page and channel. Each opens its own thread and can run first.
The second case checks the result of closing the thread, so cleanup must also handle an already closed panel.

```ts
import { Users } from './fixtures/userStates';
import { HomeChannel } from './page-objects';
import { createTargetChannelAndReturnFullRoom, deleteChannel, sendMessage } from './utils';
import { expect, test, useSerialPage } from './utils/test';

test.use({ storageState: Users.admin.state });

test.describe('Thread replies', () => {
	let room: { name: string; _id: string };
	let home: HomeChannel;

	test.beforeAll(async ({ api }) => {
		const { channel } = await createTargetChannelAndReturnFullRoom(api);
		if (!channel.name) {
			throw new Error('Thread replies require a named channel');
		}
		room = { name: channel.name, _id: channel._id };
	});

	useSerialPage(async (page) => {
		home = new HomeChannel(page);
		await home.gotoChannel(room.name);
	});

	test.beforeEach(async ({ api }) => {
		const id = await sendMessage(api, room._id, 'Release notes');
		const parent = home.content.getMessageById(id);
		await parent.hover();
		await parent.getByRole('button', { name: 'Reply in thread' }).click();
		await home.content.waitForThread();
	});

	test.afterEach(async () => {
		if (await home.btnContextualbarClose.isVisible()) {
			await home.btnContextualbarClose.click();
			await expect(home.btnContextualbarClose).toBeHidden();
		}
	});

	test.afterAll(async ({ api }) => {
		if (room) {
			await deleteChannel(api, room.name);
		}
	});

	test('shows a reply in the open thread', async () => {
		await home.content.sendMessageInThread('Ready for review');
		await expect(home.content.lastUserThreadMessage).toHaveText('Ready for review');
	});

	test('closing the thread returns to the channel', async ({ page }) => {
		await expect(page).toHaveURL(/thread/);
		await home.btnContextualbarClose.click();
		await expect(page).toHaveURL(`/channel/${room.name}`);
		await expect(home.threadComposer.inputMessage).toBeHidden();
	});
});
```

## Migrating an existing suite

Keep PRs to at most five files so reviews stay tractable.

1. **Baseline** the spec with three runs and record the median. When local EE runs are unavailable, use comparable CI runs and link them in the PR.
2. **Separate setup from behavior.** Move prerequisites to [API helpers](#api-helpers-for-state-seeding). Keep the user actions and assertions that prove the behavior. Reuse a page only if each test can still run alone.
3. **Verify isolation.** Run the changed cases individually and as a group. Check for leftover preferences, filters, dialogs and permissions. If you combine cases, account for every original assertion in the PR.
4. **Repeat the measurement.** Record the before and after medians, which setup moved to the API and which cases need isolation. For gains below 30%, reconsider whether the added coupling is worthwhile.

### Comparing CI runs

Compare EE and CE separately. Use several successful `develop` merge queue runs as a baseline
and compare the draft before and after the change on the same base. Keep the shard count, worker
count and coverage settings fixed. Check test names and outcomes per shard, including skips and
retries. If cases moved or were combined, explain the difference before claiming a speedup.

| Question | Measurement |
| --- | --- |
| Which spec is expensive? | Sum successful first-attempt Playwright case durations per spec. Report retries and failures separately. This sum excludes work outside individual tests, including shared setup. |
| Which shard finishes slowly? | Compare full job durations from start to finish, including app startup, hooks, coverage merge and cleanup. Inspect step timings when a faster spec leaves the job slow. |
| How long did the UI checks take? | Measure from the first UI job start to the last finish. Staggered starts can make this longer than the slowest job. Sum job durations separately for total runner time. |

If startup is slow across unrelated specs, compare the time from the test command to Playwright's
first test. In [PR #44538](https://github.com/RocketChat/Rocket.Chat/pull/44538), Git diff collection
timed out on pull request runs. The [Playwright config](../../playwright.config.ts) skips that diff on
pull requests only. Count that saving separately from faster tests.

[The rebased draft](https://github.com/RocketChat/Rocket.Chat/actions/runs/50655963802)
and [the optimized run](https://github.com/RocketChat/Rocket.Chat/actions/runs/50694684344) used five EE
and four CE shards. The slowest job fell from 22m47s to 19m46s, but EE 3/5 rose from 15m51s
to 19m46s. The experiment's 20-minute job and 80-second spec targets were met on that run.
With only 14 seconds to spare, check more runs before treating the result as typical.

## Anti-patterns to flag in review

- Sending setup messages through the composer when `sendMessage(api, ...)` would create the same starting state.
- Opening menus or modals purely to create a discussion, thread, or DM as a setup step.
- Sharing a page across cases that depend on different browser preferences, or making a test depend on the preceding test's data.
- Repeating a full app load for each action in the same room without an isolation requirement.
- Bypassing [page object navigation](#navigation-goto-owns-the-wait) or searching for a newly created room just to open it.
- Inline `api.post('/im.create', …)` / `api.post('/chat.sendMessage', …)` in a spec instead of extending the helpers in `utils/`.
- `page.waitForResponse()` to know a list or page is ready, without a `TODO` naming the missing UI signal (see [Lists that update in place](#lists-that-update-in-place)).
- `fill()` on a search box followed by an assertion that was already true before typing.
