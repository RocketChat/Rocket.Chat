# Iframes

Apps can embed a page of their own with the `iframe` block: one frame among the other blocks of a modal or contextual bar. Messages and banners do not accept the block.

The block is drawn by [`IframeBlock.tsx`](../../../packages/fuselage-ui-kit/src/blocks/IframeBlock.tsx), which also runs the bridge.

## Which pages load

- **Absolute `https` URLs from another origin than the workspace.** Sandboxed with `allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads`. The page keeps its own origin (storage, cookies); that is safe only because it is never the workspace's.
- **The app's own public endpoints, `/api/apps/public/…`**, written as a path. Same sandbox **without** `allow-same-origin`: the page gets an opaque origin, so it cannot read the workspace's storage or call its API with the user's session. Its messages arrive with origin `"null"`, and the host posts to it with target origin `*`, so anything the frame navigates to also receives `data`.

Anything else shows the block's `title` in place of the frame. `allow` (camera, microphone, clipboard, fullscreen, geolocation, display capture, wake lock) is passed through as the frame's permissions policy.

Put whatever the page needs to authenticate into the URL; for public endpoints, prefer a short-lived token the app checks.

## The bridge

All messages are plain objects with `source: 'rocket.chat-uikit-iframe'`. Types and the guard are exported from `@rocket.chat/ui-kit` (`IframeBridgePageMessage`, `IframeBridgeHostMessage`, `isIframeBridgePageMessage`).

The host accepts a message only when it comes from the frame's window **and** from the expected origin (the origin of `url`, or `"null"` for app endpoints), and posts only to that origin (`*` for app endpoints).

### App → page

```
{ source, type: 'data', data, context: { appId, blockId, actionId, viewId, rid } }
```

Sent on frame load, when the page posts `ready`, and whenever the app replaces the view with a **different** `data` value (`contextual_bar.update`, `modal.update`, or a view update in response to an interaction). Updating `data` never reloads the page; changing `url` does.

### Page → app

| Message | Effect |
| --- | --- |
| `{ source, type: 'ready' }` | The host answers with `data`. Send it once the page's listener is up, since the load-time post may arrive first. |
| `{ source, type: 'action', value }` | A `blockAction` with the block's `blockId`/`actionId` and `value` reaches `executeBlockActionHandler`. The app's response is applied as usual, so it can update `data`, open a modal or close the bar. |
| `{ source, type: 'state', value }` | Stored as view state under `blockId`/`actionId`; arrives with `viewSubmit` and `viewClosed` in `view.state`. Nothing is sent to the app right away. |
| `{ source, type: 'resize', height }` | Sets the frame height (40–4000 px). |

`value` must serialize to at most 64 KiB of JSON. A page may burst 10 actions, then one per second; extra actions are dropped. Without `actionId`, `action` and `state` are ignored.

### Request / reply

There is no built-in reply. To answer a page, the app responds to the `action` with a view update whose `data` carries the answer, for example echoing a request id the page put in `value`.

## Page helper

```html
<script>
	const SOURCE = 'rocket.chat-uikit-iframe';
	let host;
	const rc = {
		onData: () => {},
		action: (value) => parent.postMessage({ source: SOURCE, type: 'action', value }, host ?? '*'),
		state: (value) => parent.postMessage({ source: SOURCE, type: 'state', value }, host ?? '*'),
		resize: (height = document.documentElement.scrollHeight) => parent.postMessage({ source: SOURCE, type: 'resize', height }, host ?? '*'),
	};
	addEventListener('message', (e) => {
		if (e.source !== parent || e.data?.source !== SOURCE || e.data.type !== 'data') return;
		host = e.origin; // pin the workspace origin once known
		rc.onData(e.data.data, e.data.context);
	});
	parent.postMessage({ source: SOURCE, type: 'ready' }, '*');
</script>
```

Pin the expected workspace origin in the page when it is known, instead of trusting the first sender.

## App side

```ts
const frame = { type: 'iframe', url: 'https://board.example.com/?room=' + room.id, title: 'Board', height: 480, actionId: 'board', data: { tasks } };

await modify.getUiController().openSurfaceView(
	{
		type: UIKitSurfaceType.CONTEXTUAL_BAR,
		title: { type: 'plain_text', text: 'Board' },
		blocks: [frame],
	},
	{ triggerId },
	user,
);

// In executeBlockActionHandler: a page action, answered with new data
if (actionId === 'board') {
	const tasks = await save(value);
	return context.getInteractionResponder().updateContextualBarViewResponse({ id: viewId, title, blocks: [{ ...frame, data: { tasks } }] });
}
```

The view must keep its `id` across updates, and an update replaces the whole view, so resend `url` unchanged.
