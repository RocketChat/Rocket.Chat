# Stories in apps/meteor

How to write a story for a screen in `apps/meteor`, and how to give it a visual regression baseline.

## What a screen's stories render

A screen's stories render its view with args and no decorators: loaded, empty, long content, and every state a
layout review needs. Each screen also gets one story of its container, set up through the `appRoot` parameter, for
the data states: loading, error (an endpoint that rejects) and licence-gated. A view that reads the room, the
subscription or another app-local context gets that value as a prop before its stories are written, following
[view-isolation.md](view-isolation.md).

## The app root

Every story renders inside one app root, built in `.storybook/preview.ts` with the real English translations. A story
adds what it needs through the `appRoot` parameter, never by building a second root in a decorator: a second root
has no translations, so the story shows raw keys.

```tsx
import { appRoot } from '../../stories/appRoot';

export const WithoutLicense: Story = {
	parameters: appRoot((root) => root.withJohnDoe().withLicense([])),
};
```

An endpoint the story doesn't mock rejects with "not implemented", so a missing mock shows up as an error state.
Endpoint mocks return what the server sends over the wire: pass a fixture with dates through `serialize` from
`client/stories/serialize.ts`.

## Shared setup

`client/stories/` holds what more than one story file needs:

| Module | Gives a story |
| --- | --- |
| `fixtures/workspace.ts` | `withWorkspace`: a signed-in member with a realistic set of rooms in the sidebar; `withFeaturePreviews(...names)` |
| `decorators/reactRootDecorator` | the element the app mounts into, so full-screen layouts fill the viewport |
| `decorators/layoutDecorator` | another layout, such as embedded |
| `decorators/roomDecorator` | a room the user is subscribed to, for views that still read the room context |
| `decorators/roomToolboxDecorator` | the room actions a member sees by default |
| `decorators/contextualbarDecorator` | a full-height contextual bar, for room panels |
| `decorators/formDecorator` | a form, for sections that read it through `useFormContext` |
| `decorators/modalRootDecorator` | the `#modal-root` element UiKit modals portal into |
| `decorators/emojiPickerDecorator` | a stub emoji picker |

Faker is seeded once per story, so fake data is the same on every run. Use fixed dates in fixtures.

## Visual regression

A story opts in with the `visual-regression` tag, on the story or on the whole file:

```tsx
export default {
	tags: ['visual-regression'],
	component: RoomHeader,
} satisfies Meta<typeof RoomHeader>;
```

Tag screens, layouts and the states of a screen a layout review needs; leave out small parts, single inputs and
stories that only exist to try a control. The baselines are in `apps/meteor/tests/visual-regression/snapshots`.
They are rendered in the arm64 Playwright image with the clock fixed at the time in `visualRegression` in
`apps/meteor/package.json`, so a date that depends on "now" is the same on every run.

- `yarn visual-regression` in `apps/meteor` builds Storybook and compares the tagged stories in Docker.
- `yarn visual-regression-update` writes the baselines for new stories and for stories that changed.

In CI, the meteor leg of `ci-test-visual-regression.yml` runs when `@rocket.chat/meteor` is affected. A pull request
that changes pixels on purpose gets the `visual-change-approved` label: the comparison still reports, the baselines
are regenerated and uploaded as an artifact, and committing them is a `test:` commit reviewed against the change.
