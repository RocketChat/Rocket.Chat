# View isolation

A screen piece (anything under `apps/meteor/client/views/`) should run without Meteor and without a browser: in a test, in Storybook, and one day in React Native. The rules below keep the web-only parts at the edges, where they can be swapped. React Native is planned work, not shipped: nothing here depends on it, and every rule pays off in tests today.

## 1. Presentation takes props; each subpart with data has its own container

- Reusable components (`apps/meteor/client/components/**`, `packages/ui-client`, layout containers) and presentational views take only props and callbacks: no `useEndpoint`, `useQuery`, `useStream`, router, browser APIs or Meteor.
- A subpart that needs data gets a thin container next to it (the `XWithData` pattern, or `X` rendering `XView`). The container owns its query and its loading or Suspense boundary, and passes props down. Don't lift queries to the top of the screen: `useEndpoint` plus `useQuery` are already platform-isolated through `ui-contexts` (another platform provides another `ServerContext`), and lifting them makes the whole screen suspend and remount on every refetch. One slow query should only affect its subpart.
- Screen-level orchestration that isn't a query goes in a named hook (`useXActions`): actions that combine endpoint, router, toast and modal, state shared between subparts, effects that touch the platform.
- Containers and hooks reach the world only through `ui-contexts` ([section 2](#2-reach-the-server-and-the-app-only-through-rocketchatui-contexts)); browser APIs sit behind a hook ([section 3](#3-browser-apis-live-behind-a-hook)); web-only widgets behind an app component ([section 4](#4-web-only-widgets-go-through-a-component-the-app-owns)).

```tsx
// illustrative
// ✅ the container owns the query and its loading boundary; the view takes props
const OutlookEventsListWithData = () => {
	const getEvents = useEndpoint('GET', '/v1/outlook-calendar.list');
	const { data, isLoading } = useQuery({ queryKey: ['outlook-events'], queryFn: () => getEvents() });
	const { onOpenCalendar } = useOutlookEventsActions();

	return <OutlookEventsList events={data?.events} isLoading={isLoading} onOpenCalendar={onOpenCalendar} />;
};

// the hook orchestrates; the platform access stays in useExternalLink
const useOutlookEventsActions = () => {
	const openExternalLink = useExternalLink();
	return { onOpenCalendar: (url: string) => openExternalLink(url) };
};

// ❌ a presentational component that calls useEndpoint or useQuery itself
// ❌ a view that calls window.open and orchestrates endpoint, router and toast inline
const OutlookEventsList = () => {
	const getEvents = useEndpoint('GET', '/v1/outlook-calendar.list');
	…
	return <Button onClick={() => window.open(outlookUrl, '_blank')}>…</Button>;
};
```

Where it holds: `views/room/UserCard/UserCardWithData.tsx` owns its user query and loading state and hands props to `UserCard`, and `views/mediaCallHistory/MediaCallHistoryInternal.tsx` takes `data`, `onClose` and callbacks as props, with its actions in `useMediaCallInternalHistoryActions`.

## 2. Reach the server and the app only through `@rocket.chat/ui-contexts`

Views and their hooks read and change the world through `useEndpoint`, `useStream`, `useRouter`, `useSetting`, `useUser`, `useTranslation` and the toast and modal contexts. A test or another platform provides those contexts; it cannot provide Meteor.

- No `meteor/*` import in `client/views/**`. There are none today, and the lint rule keeps it so.
- No import from `apps/meteor/app/**`, and none from the client's Meteor shims in `apps/meteor/client/meteor/**`. A view that needs one gets a new method on a `ui-contexts` context, provided by the app.

## 3. Browser APIs live behind a hook

`window`, `document`, `navigator`, `localStorage`, `sessionStorage` and `matchMedia` are not used inline in a view. A hook owns the access, in the shape [dom-hooks.md](dom-hooks.md) describes (a callback ref when it binds to a node), and the view calls the hook. Prefer an existing hook (`useLocalStorage`, `useMediaQuery` from `@rocket.chat/fuselage-hooks`) over a new one.

The scan counts hooks too, not only components: a hook that touches the browser is the one place a native twin has to be written, so it should stay small and named for what it does (`useOpenExternalUrl`, not `useWindow`).

## 4. Web-only widgets go through a component the app owns

react-aria menus and selects, `react-virtuoso`, `react-dom` portals and `@rocket.chat/gazzodown` rendering have no React Native version. A screen doesn't import them. It uses an app component with the props the screen needs, and that component is the one that gets a native twin.

`node scripts/scan-view-isolation.mjs` reports direct uses of the widgets it checks in views, such as `react-virtuoso` imports and `createPortal` calls; the script holds the full set of patterns (see [section 6](#6-what-ci-measures)). A shared virtualized list starts from `client/components/PaginatedVirtualList/`, the app-owned virtua wrapper. `GenericMenu` (`packages/ui-client`) forwards the props of the web `Menu`, so its contract is still the web one.

`Select` and `FocusScope` are not among these widgets: they come from Fuselage, whose native entry is the twin, so the app doesn't wrap them.

## 5. Platform files

A component that must differ per platform gets a sibling with a `.native.tsx` extension and the same props type, and both import that type from one place:

```
VirtualizedList/
  VirtualizedList.tsx          web, picked by Vite
  VirtualizedList.native.tsx   React Native, picked by Metro, never seen by Vite
  VirtualizedListProps.ts      the contract
```

Add a `.native.tsx` file only together with the native consumer that needs it.

## 6. What CI measures

Two checks keep the rules from eroding:

- Imports are a lint rule. The `no-restricted-imports` override for `apps/meteor/client/views/**/*.{ts,tsx}` in `.oxlintrc.json` is an error on `meteor/*` and on any import that reaches `apps/meteor/app/**` or `apps/meteor/client/meteor/**` by relative path or the `/` alias. Specs, stories and test folders are exempt. A site that can't move yet carries an `oxlint-disable-next-line` naming the migration proposal.
- `node scripts/scan-view-isolation.mjs` counts `window`, `document`, `navigator`, `localStorage`, `sessionStorage` and `matchMedia` used as identifiers across `apps/meteor/client/views/**/*.{ts,tsx}` (specs, stories and test folders excluded), in three groups:
  - Component hits (target 0): the browser call is in a component or any other code that is not a hook.
  - Hook hits (a floor): the file name starts with `use` followed by an uppercase letter or digit, or the identifier sits inside a function declaration, a `const` arrow or function expression, or an object or class method with such a name. A hook is where a browser call belongs: extracting a call into a hook inside `views/` moves one hit from the component group to the hook group.
  - Exempt hits: the folders in `EXEMPT_FOLDERS` in the script (`views/root/`, `views/conference/`, `views/room/contextualBar/VideoConference/`) are web-only by design (analytics, GTM, iframe auth, the call window and its popout). Their hits are not component or hook hits.

Web-only widgets are also listed, report only and never failing CI: `react-virtuoso` value imports, `virtua` `VList` imports, `GenericMenu` imports and `createPortal` calls in views. They show how much of the views a native client would have to replace.

The CI lint job fails when a group rises above its ceiling in `.github/workflows/ci-code-check.yml`: `--max` for component hits, `--max-hook` for hook hits, `--max-exempt` for exempt hits. The ceilings are separate, not a sum, so a new component hit cannot hide behind a hook hit that was deleted, and exempt code cannot grow unnoticed. `layout/` folders are scanned too: unlike in `scan-raw-layout.mjs`, nothing makes a container exempt from using the browser. A ceiling only goes up in the one case above: an extraction into a hook lowers `--max` and raises `--max-hook` by the same amount in the same change. Otherwise ceilings only go down: when a change lowers a count, the script says so and the same change lowers the flag. Every finding is listed with its `file:line` in the output JSON.

What is left to migrate, and in what order, is in [the view isolation migration proposal](../proposals/view-isolation-migration.md).
