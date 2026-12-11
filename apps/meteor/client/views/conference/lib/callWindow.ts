import type { IVideoCallWindow } from '@rocket.chat/desktop-api';

import { _relativeToSiteRootUrl } from '../../../lib/absoluteUrl';

/** How long to let `window.close` take effect before assuming it was refused. */
const CLOSE_GRACE = 500;

/** The id that stands for a call that does not exist yet — the window opens before the conference is created. */
export const NEW_CONFERENCE_ID = 'new';

const CONFERENCE_WINDOW_NAME = 'rocketchat-conference';

/**
 * The name of the window a conference lives in. One window per call, so asking for a call again finds its window
 * and asking for another opens one beside it. A call about to be started is named after the room it is for.
 */
export const conferenceWindowName = (callId: string, rid?: string | null): string =>
	callId === NEW_CONFERENCE_ID && rid ? `${CONFERENCE_WINDOW_NAME}-${NEW_CONFERENCE_ID}-${rid}` : `${CONFERENCE_WINDOW_NAME}-${callId}`;

/** Names this window after the call it has just started, so it is found as that call's window from then on. */
export const nameCallWindowAfter = (callId: string): void => {
	window.name = conferenceWindowName(callId);
};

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

const CALL_MOVED = 'rocketchat-conference-moved';

type CallMovedMessage = { type: typeof CALL_MOVED; callId: string };

const isCallMovedMessage = (data: unknown): data is CallMovedMessage =>
	typeof data === 'object' && data !== null && 'type' in data && data.type === CALL_MOVED && 'callId' in data;

/**
 * Tells the window that opened this one that the call is now held somewhere else, so this window going away is
 * not the reader leaving it.
 */
export const tellOpenerCallMoved = (callId: string): void => {
	const opener: Window | null = window.opener;

	opener?.postMessage({ type: CALL_MOVED, callId } satisfies CallMovedMessage, window.location.origin);
};

/** The call a window of ours said has moved, if that is what the message says. */
export const movedCallIn = (event: MessageEvent<unknown>): string | undefined =>
	event.origin === window.location.origin && isCallMovedMessage(event.data) ? event.data.callId : undefined;
