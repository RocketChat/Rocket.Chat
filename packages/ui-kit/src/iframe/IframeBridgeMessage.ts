/** Tags every bridge message, so the host and the page ignore unrelated `postMessage` traffic. */
export const IFRAME_BRIDGE_SOURCE = 'rocket.chat-uikit-iframe';

/**
 * Fragment parameter that carries the bridge token to pages without an origin of their own (app endpoints). Such a
 * page must send it back in `ready`: it is how the host tells the page it loaded apart from one it navigated to.
 */
export const IFRAME_BRIDGE_TOKEN_PARAM = 'rc-uikit-bridge';

/** Largest `value` the host forwards from a page in `action` and `state` messages, in bytes of UTF-8 encoded JSON. */
export const IFRAME_BRIDGE_MAX_VALUE_BYTES = 64 * 1024;

/** Where the frame is, sent to the page with every `data` message. */
export type IframeBridgeContext = {
	appId: string;
	blockId: string;
	actionId?: string;
	viewId?: string;
	rid?: string;
};

/** Host → page, on the window: answers `ready` with a `MessagePort` in `ports[0]`. Everything else goes over that port. */
export type IframeBridgeConnectMessage = {
	source: typeof IFRAME_BRIDGE_SOURCE;
	type: 'connect';
};

/** Host → page, over the port: the block's current `data`. */
export type IframeBridgeDataMessage = {
	source: typeof IFRAME_BRIDGE_SOURCE;
	type: 'data';
	data: unknown;
	context: IframeBridgeContext;
};

export type IframeBridgeHostMessage = IframeBridgeConnectMessage | IframeBridgeDataMessage;

/** Page → host. `ready` goes to the parent window; the others go over the port the host sent in `connect`. */
export type IframeBridgePageMessage =
	/** The page is listening; the host answers with `connect`. `token` is required from app endpoints. */
	| { source: typeof IFRAME_BRIDGE_SOURCE; type: 'ready'; token?: string }
	/** Sends `value` to the app as a block action. */
	| { source: typeof IFRAME_BRIDGE_SOURCE; type: 'action'; value: unknown }
	/** Stores `value` in the view state, sent to the app on submit and close. */
	| { source: typeof IFRAME_BRIDGE_SOURCE; type: 'state'; value: unknown }
	/** Asks for a new frame height in pixels. */
	| { source: typeof IFRAME_BRIDGE_SOURCE; type: 'resize'; height: number };

export const isIframeBridgePageMessage = (message: unknown): message is IframeBridgePageMessage => {
	if (typeof message !== 'object' || message === null) {
		return false;
	}

	const { source, type } = message as { source?: unknown; type?: unknown };
	if (source !== IFRAME_BRIDGE_SOURCE) {
		return false;
	}

	switch (type) {
		case 'ready': {
			const { token } = message as { token?: unknown };
			return token === undefined || typeof token === 'string';
		}
		case 'action':
		case 'state':
			return 'value' in message;
		case 'resize':
			return Number.isFinite((message as { height?: unknown }).height);
		default:
			return false;
	}
};
