import type { IVideoCallWindow } from '@rocket.chat/desktop-api';

import { _relativeToSiteRootUrl } from '../../../lib/absoluteUrl';

/** How long to let `window.close` take effect before assuming it was refused. */
const CLOSE_GRACE = 500;

/** The id that stands for a call that does not exist yet — the window opens before the conference is created. */
export const NEW_CONFERENCE_ID = 'new';

/**
 * The desktop app's bridge for its video call window, where it has one: under `RocketChatDesktop` since desktop
 * 4.18, and a global of its own before that.
 */
const desktopCallWindow = (): IVideoCallWindow | undefined => window.RocketChatDesktop?.videoCall ?? window.videoCallWindow;

/**
 * Closes the call window.
 *
 * Three strategies, tried in order:
 *
 * 1. **Desktop app**: the desktop app's preload exposes a `close()` for its video call window.
 *    `window.close()` does not reliably close a BrowserWindow that wasn't opened by `window.open()`, and
 *    the desktop app opens the conference window internally via `openInternalVideoChatWindow`.
 * 2. **Browser**: `window.close()` works when the window was opened by script (`window.open`).
 * 3. **Fallback**: navigate to `/home` so the user at least leaves the call. Through the site root, because a
 *    workspace served under `ROOT_URL_PATH_PREFIX` has no `/home` at the origin — that address is another
 *    application's, or a 404.
 */
export const closeCallWindow = (): void => {
	const desktop = desktopCallWindow();

	if (desktop?.close) {
		desktop.close();
		return;
	}

	window.close();
	setTimeout(() => window.location.assign(_relativeToSiteRootUrl('/home')), CLOSE_GRACE);
};

const CALL_HOLDER = 'rocketchat-conference-holder';

type CallHolder = { callId: string; elsewhere: boolean };

type CallHolderMessage = CallHolder & { type: typeof CALL_HOLDER };

const isCallHolderMessage = (data: unknown): data is CallHolderMessage =>
	typeof data === 'object' &&
	data !== null &&
	'type' in data &&
	data.type === CALL_HOLDER &&
	'callId' in data &&
	typeof data.callId === 'string' &&
	'elsewhere' in data &&
	typeof data.elsewhere === 'boolean';

/**
 * Tells the window that opened this one where the call is held. Held elsewhere, this window going away is not
 * the reader leaving it.
 */
export const tellOpenerCallHolder = (callId: string, elsewhere: boolean): void => {
	const opener: Window | null = window.opener;

	opener?.postMessage({ type: CALL_HOLDER, callId, elsewhere } satisfies CallHolderMessage, window.location.origin);
};

/** What a window of ours said about where its call is held, if that is what the message says. */
export const callHolderIn = (event: MessageEvent<unknown>): CallHolder | undefined =>
	event.origin === window.location.origin && isCallHolderMessage(event.data)
		? { callId: event.data.callId, elsewhere: event.data.elsewhere }
		: undefined;
