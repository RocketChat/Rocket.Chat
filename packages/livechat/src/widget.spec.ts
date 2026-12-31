import { ok } from 'node:assert/strict';

const widgetOrigin = 'https://chat.example';
const popup = document.createElement('iframe');
let embedded: Window;

const receive = (source: Window, fn: string, args: unknown[] = [], origin = widgetOrigin) => {
	window.dispatchEvent(new MessageEvent('message', { source, origin, data: { src: 'rocketchat', fn, args } }));
};

beforeAll(async () => {
	jest.useFakeTimers();
	Object.assign(window, { RocketChat: { _: [], url: `${widgetOrigin}/livechat` } });
	Object.defineProperty(window, 'matchMedia', { value: () => ({ matches: false, addListener: jest.fn() }), configurable: true });
	// The embed script reads its configuration and creates the iframe at module load.
	await import('./widget');
	const frame = document.querySelector<HTMLIFrameElement>('#rocketchat-iframe');
	ok(frame?.contentWindow);
	embedded = frame.contentWindow;
	document.body.appendChild(popup);
});

afterAll(() => {
	jest.useRealTimers();
	jest.restoreAllMocks();
	popup.remove();
	document.querySelector('.rocketchat-widget')?.remove();
});

it('only releases queued commands to the configured iframe at its expected origin', () => {
	const send = jest.spyOn(embedded, 'postMessage').mockImplementation(() => undefined);
	receive(window, 'ready');
	receive(embedded, 'ready', [], 'https://other.example');
	expect(send).not.toHaveBeenCalled();

	receive(embedded, 'ready');
	expect(send).toHaveBeenCalledWith(expect.objectContaining({ fn: 'setParentUrl' }), widgetOrigin);
});

it('syncs state exactly once when the opened popout is ready, not when the iframe is ready', () => {
	const popout = popup.contentWindow;
	ok(popout);
	jest.spyOn(window, 'open').mockReturnValue(popout);
	const send = jest.spyOn(popout, 'postMessage').mockImplementation(() => undefined);
	const state = { token: 'visitor', iframe: { guest: {}, theme: {} }, customFieldsQueue: {} };
	receive(embedded, 'openPopout', [state]);
	receive(embedded, 'ready');
	receive(popout, 'ready', [], 'https://other.example');
	expect(send).not.toHaveBeenCalled();

	receive(popout, 'ready');
	receive(popout, 'ready');
	expect(send).toHaveBeenCalledTimes(1);
	expect(send).toHaveBeenCalledWith({ src: 'rocketchat', fn: 'syncState', args: [state] }, widgetOrigin);
});
