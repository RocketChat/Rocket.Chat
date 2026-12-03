import type { LayoutBlockish } from '../LayoutBlockish.js';

/** Browser features an iframe block may ask the host to delegate to its page. */
export type IframeBlockPermission =
	| 'camera'
	| 'microphone'
	| 'clipboard-read'
	| 'clipboard-write'
	| 'fullscreen'
	| 'geolocation'
	| 'display-capture'
	| 'screen-wake-lock';

/**
 * A page embedded in a sandboxed frame that can talk to the app through the iframe bridge.
 *
 * The host posts `data` to the page and posts it again whenever the app changes it, without reloading the page.
 * The page answers with `action` messages, which reach the app as block actions under `actionId`, and with
 * `state` messages, whose last value travels with the view on submit and close.
 */
export type IframeBlock = LayoutBlockish<{
	type: 'iframe';
	/** The page to embed: an absolute `https` URL from another origin than the workspace, or an app's own `/api/apps/public/…` path. */
	url: string;
	/** Names the frame for screen readers. */
	title: string;
	/** Height in pixels; the page can change it by posting `resize`. Ignored when the frame fills a contextual bar. */
	height?: number;
	/** Any JSON value; posted to the page once it is ready, and again each time the app sends a different value. */
	data?: unknown;
	/** Identifies the actions and state the page posts back; a frame without it cannot talk to the app. */
	actionId?: string;
	/** Browser features delegated to the page. */
	allow?: IframeBlockPermission[];
}>;
