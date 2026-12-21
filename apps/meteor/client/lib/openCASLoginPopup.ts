import { absoluteUrl } from './absoluteUrl';
import { getRootUrlPathPrefix } from './meteorRuntimeConfig';
import { settings } from './settings';

const openCenteredPopup = (url: string, width: number, height: number) => {
	const screenX = window.screenX ?? window.screenLeft;
	const screenY = window.screenY ?? window.screenTop;
	const outerWidth = window.outerWidth ?? document.body.clientWidth;
	const outerHeight = window.outerHeight ?? document.body.clientHeight - 22;
	// XXX what is the 22? Probably the height of the title bar.
	// Use `outerWidth - width` and `outerHeight - height` for help in
	// positioning the popup centered relative to the current window
	const left = screenX + (outerWidth - width) / 2;
	const top = screenY + (outerHeight - height) / 2;
	const features = `width=${width},height=${height},left=${left},top=${top},scrollbars=yes`;

	const newwindow = window.open(url, 'Login', features);

	if (!newwindow) {
		throw new Error('Could not open popup');
	}

	newwindow.focus();

	return newwindow;
};

const getPopupUrl = (credentialToken: string): string => {
	const loginUrl = settings.peek<string | undefined>('CAS_login_url');

	if (!loginUrl) {
		throw new Error('CAS_login_url not set');
	}

	const appUrl = absoluteUrl().replace(/\/$/, '') + getRootUrlPathPrefix();
	const serviceUrl = `${appUrl}/_cas/${credentialToken}`;
	const url = new URL(loginUrl);
	url.searchParams.set('service', serviceUrl);

	return url.href;
};

const CAS_LOGIN_MESSAGE = 'rc-cas-login';

const POPUP_CLOSE_GRACE_MS = 300;

/**
 * Resolves with the login token the server hands to the popup, or `undefined` when the popup closes without one.
 */
const waitForLoginToken = (popup: Window) => {
	return new Promise<string | undefined>((resolve) => {
		const finish = (loginToken?: string) => {
			clearInterval(checkPopupOpen);
			window.removeEventListener('message', onMessage);
			resolve(loginToken);
		};

		const onMessage = (event: MessageEvent) => {
			if (event.origin !== window.location.origin || event.source !== popup) {
				return;
			}

			if (event.data?.type !== CAS_LOGIN_MESSAGE || typeof event.data.credentialToken !== 'string') {
				return;
			}

			finish(event.data.credentialToken);
		};

		window.addEventListener('message', onMessage);

		const checkPopupOpen = setInterval(() => {
			if (popup.closed || popup.closed === undefined) {
				clearInterval(checkPopupOpen);
				// The popup closes itself right after posting, so its message can still be on the way.
				setTimeout(finish, POPUP_CLOSE_GRACE_MS);
			}
		}, 100);
	});
};

export const openCASLoginPopup = async (credentialToken: string) => {
	const popupWidth = settings.peek<number>('CAS_popup_width') || 800;
	const popupHeight = settings.peek<number>('CAS_popup_height') || 600;

	const popupUrl = getPopupUrl(credentialToken);
	const popup = openCenteredPopup(popupUrl, popupWidth, popupHeight);

	return waitForLoginToken(popup);
};
