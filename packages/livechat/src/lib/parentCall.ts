import { VALID_CALLBACKS } from '../widget';

// Embedding pages can suppress the referrer. Window identity is still required in that case.
export const parentOrigin = /^https?:/.test(document.referrer) ? new URL(document.referrer).origin : undefined;

export const getParentWindowTarget = (): Window | null => {
	if (window.parent !== window) {
		return window.parent;
	}

	const { opener }: { opener: Window | null } = window;
	return opener && !opener.closed && new URLSearchParams(window.location.search).get('mode') === 'popout' ? opener : null;
};

export const parentCall = (method: string, ...args: any[]) => {
	const data = {
		src: 'rocketchat',
		fn: method,
		args,
	};

	getParentWindowTarget()?.postMessage(data, parentOrigin || '*');
};

export const runCallbackEventEmitter = (callbackName: string, data: unknown) =>
	VALID_CALLBACKS.includes(callbackName) && parentCall('callback', callbackName, data);
