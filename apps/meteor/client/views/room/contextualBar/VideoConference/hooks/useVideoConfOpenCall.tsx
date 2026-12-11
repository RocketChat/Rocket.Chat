import { useSetModal, useSetting } from '@rocket.chat/ui-contexts';
import { useCallback } from 'react';

import { asCallUrl } from '../../../../../lib/utils/asCallUrl';
import { conferenceWindowName } from '../../../../conference/lib/callWindow';
import VideoConfBlockModal from '../VideoConfBlockModal';

/** The conference windows this page opened, by name. A reload loses these and not the windows, which keep their names. */
const conferenceWindows = new Map<string, Window>();

const POPOUT_WIDTH = 1280;
const POPOUT_HEIGHT = 800;

/**
 * `noopener` is deliberately absent: it would make `window.open` return null, which is indistinguishable from a
 * blocked popup. See [the feature
 * doc](../../../../../../../../docs/features/video-conference-persistent-chat/README.md#how-the-call-window-is-opened).
 */
const popoutFeatures = (): string => {
	const width = Math.min(POPOUT_WIDTH, window.screen.availWidth);
	const height = Math.min(POPOUT_HEIGHT, window.screen.availHeight);
	const left = Math.round((window.screen.availWidth - width) / 2);
	const top = Math.round((window.screen.availHeight - height) / 2);

	return `popup=yes,width=${width},height=${height},left=${left},top=${top}`;
};

const isBlocked = (target: Window | null): boolean => !target || target.closed;

/**
 * Opens the call as a popout, falling back to an ordinary tab when the popout is refused — some browsers
 * and extensions block popup-shaped windows while still allowing a plain one.
 */
const openCallWindow = (url: string, name: string): Window | null => {
	const popout = window.open(url, name, popoutFeatures());

	if (!isBlocked(popout)) {
		return popout;
	}

	return window.open(url, name);
};

/**
 * Opens an external provider's call, severed from this window: a live `window.opener` lets the provider's page
 * navigate the tab the user came from. Opened blank so `opener` can be cleared while still same-origin, since
 * `noopener` would return null instead of the handle `useLeaveCallOnWindowClose` watches.
 */
const openExternalCallWindow = (url: string): Window | null => {
	const target = openCallWindow('', '_blank');

	if (isBlocked(target)) {
		return target;
	}

	try {
		(target as Window).opener = null;
	} catch {
		// Still better opened than not: refusing to take the user where they are going protects nobody.
	}

	(target as Window).location.replace(url);

	return target;
};

/** The name of the window for the conference at `url`: the call in its path, or the room a new one is for. */
const windowNameFor = (url: URL): string => conferenceWindowName(url.pathname.split('/').pop() ?? '', url.searchParams.get('rid'));

/**
 * The window with this name as it is now: the one this page opened, or the one a page before it did. Opening a
 * name with no URL navigates nothing: it is that window as it is, or a new blank one when there is none.
 */
const findConferenceWindow = (name: string): Window | null => {
	const known = conferenceWindows.get(name);

	if (known && !isBlocked(known)) {
		return known;
	}

	conferenceWindows.delete(name);

	const found = window.open('', name, popoutFeatures());

	return isBlocked(found) ? null : found;
};

/**
 * Whether a conference window is showing the conference at `url`, by what it actually shows rather than the URL it
 * was last given, which can differ in string form between the start and join paths. The search as well as the path:
 * a conference the user is *about to start* is identified by the room in its query string.
 */
const showsConference = (target: Window, url: URL): boolean => {
	try {
		return target.location.pathname === url.pathname && target.location.search === url.search;
	} catch {
		// Navigated cross-origin: not our in-product conference.
		return false;
	}
};

/**
 * A conference's own window: focused rather than reloaded when the conference it shows is asked for again, since
 * reloading it would leave the call and join it again. Another conference gets another window.
 */
const openConferenceWindow = (callUrl: string): Window | null => {
	const url = asCallUrl(callUrl);
	if (!url) {
		return null;
	}

	// External provider URLs get a window of their own each time, and no way back to this one. Sent as given
	// rather than as parsed: `URL` normalises, and the provider's address is the provider's business.
	if (url.origin !== window.location.origin) {
		return openExternalCallWindow(callUrl);
	}

	const name = windowNameFor(url);
	const existing = findConferenceWindow(name);

	// Already on this conference: focus it without reloading (empty URL = no navigation) and without passing
	// features, which would otherwise resize and recentre a window the user may have arranged.
	if (existing && showsConference(existing, url)) {
		conferenceWindows.set(name, existing);
		return window.open('', name) ?? existing;
	}

	const opened = openCallWindow(callUrl, name);

	if (opened) {
		conferenceWindows.set(name, opened);
	} else {
		conferenceWindows.delete(name);
	}

	return opened;
};

export const useVideoConfOpenCall = () => {
	const setModal = useSetModal();
	const conferenceWindowEnabled = useSetting('VideoConf_Conference_Window_Enabled', false);

	const handleOpenCall = useCallback(
		(callUrl: string, providerName?: string): Window | null | undefined => {
			const desktopApp = window.RocketChatDesktop;

			if (desktopApp?.openInternalVideoChatWindow) {
				desktopApp.openInternalVideoChatWindow(callUrl, { providerName });
				return undefined;
			}

			// Nothing openable — a call with no URL yet, or an address that isn't a web address at all. Saying the
			// popup was blocked would be a lie with advice attached: allowing popups can't make this succeed, and
			// the modal's retry would refuse it again. Nothing opened, so there is nothing to report either.
			if (conferenceWindowEnabled && !asCallUrl(callUrl)) {
				return null;
			}

			// Without the call window a call is an ordinary new tab, exactly as it always was: no popup features
			// for a browser to refuse, and no window to find again.
			const open = conferenceWindowEnabled ? () => openConferenceWindow(callUrl) : () => window.open(callUrl);

			// The window is handed back so the caller can watch it — see `useLeaveCallOnWindowClose`, which is what
			// notices a call window disappearing before it could report its own departure.
			const target = open();

			// A plain tab is blocked only by `window.open` returning null, which is the test this has always made.
			// A popout can also come back already closed, which is how some blockers refuse one.
			const blocked = conferenceWindowEnabled ? isBlocked(target) : target === null;

			if (!blocked) {
				return target;
			}

			setModal(<VideoConfBlockModal onClose={(): void => setModal(null)} onConfirm={open} />);

			return null;
		},
		[conferenceWindowEnabled, setModal],
	);

	return handleOpenCall;
};
