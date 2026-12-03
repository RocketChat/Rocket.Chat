# Iframes

Apps can embed a page of their own in two ways:

- **`iframe` block**: one frame among the other blocks of a modal or contextual bar.
- **Full-iframe contextual bar**: a `ContextualBarView` with an `iframe` field. The frame fills the body; the header (title, close) and the footer buttons (`close`, `submit`) stay. `blocks` is still required by the type and is ignored, so send `[]`. In the apps-engine the field exists only on contextual bar views (`IUIKitContextualBarSurface`, `IUIKitContextualBarViewParam`, and `openSurfaceView` with `type: UIKitSurfaceType.CONTEXTUAL_BAR`), so a modal view with `iframe` does not compile.

Both use the same component ([`IframeBlock.tsx`](../../../packages/fuselage-ui-kit/src/blocks/IframeBlock.tsx)) and the same bridge. Messages and banners do not accept the block.

## Which pages load

- **Absolute `https` URLs from another origin than the workspace.** Sandboxed with `allow-scripts allow-forms allow-popups allow-downloads allow-same-origin allow-popups-to-escape-sandbox`. The page keeps its own origin, so it can use its storage; whether it gets its cookies is up to the browser's third-party cookie rules. Keeping the origin is safe only because it is never the workspace's.
- **Public endpoints of the app that sent the block, `/api/apps/public/<appId>/…`**, written as a path. The `<appId>` must be the block's app; another app's pages are refused. Sandboxed with `allow-scripts allow-forms allow-popups allow-downloads` only: the page gets an opaque origin, so it cannot read the workspace's storage or call its API with the user's session, and the popups it opens stay in the same sandbox. The host adds a bridge token to the URL fragment (`#rc-uikit-bridge=<token>`, after any fragment the URL already has), which the page must send back in `ready`.

Anything else shows the block's `title` in place of the frame.

The server backs this up for app endpoints (`/api/apps/public/…` and `/api/apps/private/…`), including their error responses. In browsers that send `Sec-Fetch-Dest`, a response loaded as anything but a top-level document (a frame, an `<object>`, an `<embed>`) gets a `Content-Security-Policy: sandbox` header without `allow-same-origin`. A page that keeps its origin therefore cannot navigate its frame to an app endpoint and run with the workspace origin. Every app endpoint response also carries `Vary: Sec-Fetch-Dest`, so a cache does not serve the unsandboxed response to a frame.

`allow` (camera, microphone, clipboard, fullscreen, geolocation, display capture, wake lock) is passed through as the frame's permissions policy for `https` pages, which scopes each feature to the page's origin. It does not apply to app endpoints, because an opaque origin never matches a permissions policy allowlist, so the host leaves it out.

Put whatever the page needs to authenticate into the URL; for public endpoints, prefer a short-lived token the app checks.

## The bridge

All messages are plain objects with `source: 'rocket.chat-uikit-iframe'`. Types, the guard and the token parameter name are exported from `@rocket.chat/ui-kit` (`IframeBridgePageMessage`, `IframeBridgeHostMessage`, `isIframeBridgePageMessage`, `IFRAME_BRIDGE_TOKEN_PARAM`).

### Connecting

1. The page posts `{ source, type: 'ready', token }` to its parent window. `token` is the fragment parameter; pages from another origin leave it out.
2. The host checks that the message comes from the frame's window, from the expected origin (the origin of `url`, or `"null"` for app endpoints) and, for app endpoints, with the right token. It answers `{ source, type: 'connect' }` with a `MessagePort` in `ports[0]`, posted to that origin (`*` for app endpoints, whose origin is opaque).
3. From then on, everything goes over that port: `data` from the host, and `action`, `state` and `resize` from the page. Messages on the window other than `ready` are ignored.

The port belongs to the document that received it. If the frame navigates away, the new document has no port and, for app endpoints, no token, so it gets nothing and can send nothing. The token does follow a redirect that the app's own endpoint answers with, so only redirect to pages the app trusts with its data. Each `ready` replaces the previous port. The host answers at most 10 `ready` messages in a burst, then one per second. Changing `url` replaces the frame, the token and the port.

### App → page

```
{ source, type: 'data', data, context: { appId, blockId, actionId, viewId, rid } }
```

Sent over the port right after `connect`, and whenever the app replaces the view with a **different** `data` value (`contextual_bar.update`, `modal.update`, or a view update in response to an interaction). Updating `data` never reloads the page.

### Page → app

| Message (over the port) | Effect |
| --- | --- |
| `{ source, type: 'action', value }` | A `blockAction` with the block's `blockId`/`actionId` and `value` reaches `executeBlockActionHandler`. The app's response is applied as usual, so it can update `data`, open a modal or close the bar. |
| `{ source, type: 'state', value }` | Stored as view state under `blockId`/`actionId`; arrives with `viewSubmit` and `viewClosed` in `view.state`. Nothing is sent to the app right away. |
| `{ source, type: 'resize', height }` | Sets the frame height (40–4000 px). Ignored in a full-iframe contextual bar. |

The `value` of an `action` or a `state` message must serialize to at most 65,536 bytes of UTF-8 encoded JSON, or the message is dropped. The host does not limit the `data` it sends to the page. A page may burst 10 `action` messages, then send one per second, and `state` messages have a separate allowance with the same limits; messages over the limit are dropped. Without `actionId`, `action` and `state` are ignored.

### Request / reply

There is no built-in reply. To answer a page, the app responds to the `action` with a view update whose `data` carries the answer, for example echoing a request id the page put in `value`.

## Page helper

```html
<script>
	const SOURCE = 'rocket.chat-uikit-iframe';
	// The workspace that embeds this page: `ready` goes only there, and only its `connect` is accepted.
	const WORKSPACE_ORIGIN = 'https://chat.example.com';
	const token = new URLSearchParams(location.hash.slice(1)).get('rc-uikit-bridge') ?? undefined;
	let port;
	const send = (message) => port?.postMessage({ source: SOURCE, ...message });
	const rc = {
		onData: () => {},
		action: (value) => send({ type: 'action', value }),
		state: (value) => send({ type: 'state', value }),
		resize: (height = document.documentElement.scrollHeight) => send({ type: 'resize', height }),
	};
	addEventListener('message', (e) => {
		if (e.source !== parent || e.origin !== WORKSPACE_ORIGIN || e.data?.source !== SOURCE || e.data.type !== 'connect' || !e.ports[0]) return;
		port = e.ports[0];
		port.onmessage = ({ data }) => {
			if (data?.source === SOURCE && data.type === 'data') rc.onData(data.data, data.context);
		};
	});
	parent.postMessage({ source: SOURCE, type: 'ready', token }, WORKSPACE_ORIGIN);
</script>
```

Set `WORKSPACE_ORIGIN` to the workspace that embeds the page, for example from a query parameter the app signs. Never trust the first sender. A page without an origin of its own can still post to `WORKSPACE_ORIGIN`, since the target origin names the receiver.

## App side

```ts
const frame = { type: 'iframe' as const, url: 'https://board.example.com/?room=' + room.id, title: 'Board', height: 480, actionId: 'board', data: { tasks } };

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

### Full-iframe contextual bar

```ts
await modify.getUiController().openSurfaceView(
	{
		type: UIKitSurfaceType.CONTEXTUAL_BAR,
		title: { type: 'plain_text', text: 'Board' },
		blocks: [],
		iframe: frame,
	},
	{ triggerId },
	user,
);
```

Updates work the same way: resend the view with `iframe: { ...frame, data }`.
