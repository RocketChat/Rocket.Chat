/**
 * @jest-environment-options {"url": "https://workspace.example.com/channel/general"}
 */
import { MessageChannel as NodeMessageChannel } from 'node:worker_threads';

import { MockedServerContext } from '@rocket.chat/mock-providers';
import * as UiKit from '@rocket.chat/ui-kit';
import { act, render, screen, waitFor } from '@testing-library/react';
import type { ContextType } from 'react';

import IframeBlock from './IframeBlock';
import { UiKitContext } from '../contexts/UiKitContext';
import { contextualBarParser } from '../surfaces';

const pageOrigin = 'https://page.example.com';
const workspaceOrigin = 'https://workspace.example.com';

// jsdom has no MessageChannel; Node's delivers messages asynchronously, like a browser's.
const openPorts: Array<{ close(): void }> = [];
beforeAll(() => {
	Object.assign(globalThis, {
		MessageChannel: class extends NodeMessageChannel {
			constructor() {
				super();
				openPorts.push(this.port1, this.port2);
			}
		},
	});
});

afterEach(() => {
	openPorts.splice(0).forEach((port) => port.close());
	jest.restoreAllMocks();
});

const iframe = (overrides: Partial<UiKit.IframeBlock> = {}): UiKit.IframeBlock => ({
	type: 'iframe',
	blockId: 'board',
	actionId: 'board-action',
	url: `${pageOrigin}/board`,
	title: 'Task board',
	data: { tasks: 1 },
	...overrides,
});

const renderIframe = (block: UiKit.IframeBlock, context: Partial<ContextType<typeof UiKitContext>> = {}, { fill = false } = {}) => {
	const value = {
		action: jest.fn(),
		updateState: jest.fn(),
		appId: 'app-1',
		viewId: 'view-1',
		rid: 'room-1',
		values: {},
		...context,
	};
	const ui = (b: UiKit.IframeBlock) => (
		<MockedServerContext>
			<UiKitContext.Provider value={value}>
				{fill ? (
					<IframeBlock block={b} context={UiKit.BlockContext.BLOCK} index={0} surfaceRenderer={contextualBarParser} fill />
				) : (
					contextualBarParser.render([b])
				)}
			</UiKitContext.Provider>
		</MockedServerContext>
	);
	const view = render(ui(block));

	const getFrame = () => screen.getByTitle('Task board') as HTMLIFrameElement;
	const spyOnFrame = (frame: HTMLIFrameElement) => {
		if (!frame.contentWindow) {
			throw new Error('frame has no window');
		}
		return jest.spyOn(frame.contentWindow, 'postMessage').mockImplementation(() => undefined);
	};
	const frame = getFrame();

	return {
		...view,
		value,
		frame,
		postMessage: spyOnFrame(frame),
		getFrame,
		spyOnFrame,
		rerenderBlock: (b: UiKit.IframeBlock) => view.rerender(ui(b)),
	};
};

const bridge = (message: Record<string, unknown>) => ({ source: UiKit.IFRAME_BRIDGE_SOURCE, ...message });

const fromWindow = (frame: HTMLIFrameElement, data: unknown, origin = pageOrigin, source: Window | null = frame.contentWindow) =>
	act(() => {
		window.dispatchEvent(new MessageEvent('message', { data, origin, source }));
	});

const tokenOf = (frame: HTMLIFrameElement) =>
	new URLSearchParams(new URL(frame.src).hash.slice(1)).get(UiKit.IFRAME_BRIDGE_TOKEN_PARAM) ?? undefined;

type PagePort = { postMessage(message: unknown): void; received: unknown[] };

/** Sends `ready` as the page would and returns the port the host handed over, or `undefined` if it handed none. */
const connect = (
	frame: HTMLIFrameElement,
	postMessage: jest.SpyInstance,
	{ origin = pageOrigin, token = tokenOf(frame) }: { origin?: string; token?: string | null } = {},
) => {
	postMessage.mockClear();
	// `null` sends `ready` without a token.
	fromWindow(frame, bridge({ type: 'ready', token: token ?? undefined }), origin);

	const call = postMessage.mock.calls.find(([message]) => (message as { type?: string }).type === 'connect');
	if (!call) {
		return undefined;
	}

	const [, targetOrigin, transfer] = call as [unknown, string, Array<InstanceType<typeof NodeMessageChannel>['port2']>];
	const port = transfer[0];
	const received: unknown[] = [];
	port.on('message', (message: unknown) => received.push(message));
	return { targetOrigin, port: { postMessage: (message: unknown) => port.postMessage(message), received } as PagePort };
};

const connected = (...args: Parameters<typeof connect>) => {
	const result = connect(...args);
	if (!result) {
		throw new Error('the host did not connect');
	}
	return result.port;
};

/** Lets messages already posted between ports arrive. */
const flush = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

it('loads a page from another origin in a sandboxed frame that keeps its origin', () => {
	const { frame } = renderIframe(iframe({ allow: ['clipboard-write', 'fullscreen'] }));

	expect(frame).toHaveAttribute('src', `${pageOrigin}/board`);
	expect(frame.getAttribute('sandbox')).toContain('allow-scripts');
	expect(frame.getAttribute('sandbox')).toContain('allow-same-origin');
	expect(frame).toHaveAttribute('allow', 'clipboard-write; fullscreen');
});

it('hands a port to the page on ready, only to the page origin, and sends data with its context over it', async () => {
	const { frame, postMessage } = renderIframe(iframe());

	const result = connect(frame, postMessage);

	expect(result?.targetOrigin).toBe(pageOrigin);
	await waitFor(() =>
		expect(result?.port.received).toEqual([
			{
				source: UiKit.IFRAME_BRIDGE_SOURCE,
				type: 'data',
				data: { tasks: 1 },
				context: { appId: 'app-1', blockId: 'board', actionId: 'board-action', viewId: 'view-1', rid: 'room-1' },
			},
		]),
	);
});

it('posts nothing to the window but the port, and nothing before ready', async () => {
	const { frame, postMessage, rerenderBlock } = renderIframe(iframe());

	rerenderBlock(iframe({ data: { tasks: 2 } }));
	expect(postMessage).not.toHaveBeenCalled();

	connected(frame, postMessage);
	expect(postMessage).toHaveBeenCalledTimes(1);
	expect(postMessage).toHaveBeenCalledWith(bridge({ type: 'connect' }), pageOrigin, [expect.anything()]);
});

it('sends data again only when the app sends a different value', async () => {
	const { frame, postMessage, rerenderBlock } = renderIframe(iframe());
	const port = connected(frame, postMessage);
	await waitFor(() => expect(port.received).toHaveLength(1));

	rerenderBlock(iframe({ data: { tasks: 1 } }));
	await flush();
	expect(port.received).toHaveLength(1);

	rerenderBlock(iframe({ data: { tasks: 2 } }));
	await waitFor(() => expect(port.received).toHaveLength(2));
	expect(port.received[1]).toEqual(expect.objectContaining({ type: 'data', data: { tasks: 2 } }));
});

it('sends page actions to the app as block actions without touching the view state', async () => {
	const { frame, postMessage, value } = renderIframe(iframe());
	const port = connected(frame, postMessage);

	port.postMessage(bridge({ type: 'action', value: { move: 3 } }));

	const params = { blockId: 'board', appId: 'app-1', actionId: 'board-action', value: { move: 3 }, viewId: 'view-1' };
	await waitFor(() => expect(value.action).toHaveBeenCalledWith(params, undefined));
	expect(value.updateState).not.toHaveBeenCalled();
});

it('stores page state without notifying the app', async () => {
	const { frame, postMessage, value } = renderIframe(iframe());
	const port = connected(frame, postMessage);

	port.postMessage(bridge({ type: 'state', value: 'draft' }));

	await waitFor(() => expect(value.updateState).toHaveBeenCalledWith(expect.objectContaining({ value: 'draft' }), undefined));
	expect(value.action).not.toHaveBeenCalled();
});

it('ignores ready from other origins and other windows, and page messages sent to the window', async () => {
	const { frame, postMessage, value } = renderIframe(iframe());

	expect(connect(frame, postMessage, { origin: 'https://evil.example.com' })).toBeUndefined();

	postMessage.mockClear();
	fromWindow(frame, bridge({ type: 'ready' }), pageOrigin, window);
	expect(postMessage).not.toHaveBeenCalled();

	fromWindow(frame, bridge({ type: 'action', value: 1 }));
	await flush();
	expect(value.action).not.toHaveBeenCalled();
});

it('ignores unrelated and oversized values', async () => {
	const { frame, postMessage, value } = renderIframe(iframe());
	const port = connected(frame, postMessage);

	port.postMessage({ type: 'action', value: 1 });
	port.postMessage(bridge({ type: 'action', value: 'x'.repeat(UiKit.IFRAME_BRIDGE_MAX_VALUE_BYTES + 1) }));
	// Fewer characters than the limit, but more bytes once encoded.
	port.postMessage(bridge({ type: 'action', value: 'é'.repeat(UiKit.IFRAME_BRIDGE_MAX_VALUE_BYTES / 2 + 1) }));
	port.postMessage(bridge({ type: 'state', value: 'x'.repeat(UiKit.IFRAME_BRIDGE_MAX_VALUE_BYTES + 1) }));
	await flush();

	expect(value.action).not.toHaveBeenCalled();
	expect(value.updateState).not.toHaveBeenCalled();
});

it('does not talk to the app without an actionId', async () => {
	const { frame, postMessage, value } = renderIframe(iframe({ actionId: undefined }));
	const port = connected(frame, postMessage);

	port.postMessage(bridge({ type: 'action', value: 1 }));
	port.postMessage(bridge({ type: 'state', value: 1 }));
	await flush();

	expect(value.action).not.toHaveBeenCalled();
	expect(value.updateState).not.toHaveBeenCalled();
});

it('uses the actionId as blockId when blockId is empty', async () => {
	const { frame, postMessage, value } = renderIframe(iframe({ blockId: '' }));
	const port = connected(frame, postMessage);

	port.postMessage(bridge({ type: 'action', value: 1 }));

	await waitFor(() => expect(value.action).toHaveBeenCalledWith(expect.objectContaining({ blockId: 'board-action' }), undefined));
});

it.each(['action', 'state'] as const)(
	'drops %s messages from a page that floods the bridge, then lets one through per second',
	async (type) => {
		let now = 0;
		jest.spyOn(Date, 'now').mockImplementation(() => now);
		const { frame, postMessage, value } = renderIframe(iframe());
		const handler = type === 'action' ? value.action : value.updateState;
		const port = connected(frame, postMessage);

		for (let i = 0; i < 25; i++) {
			port.postMessage(bridge({ type, value: i }));
		}
		await flush();
		expect(handler).toHaveBeenCalledTimes(10);

		now = 1500;
		port.postMessage(bridge({ type, value: 'a' }));
		port.postMessage(bridge({ type, value: 'b' }));
		await flush();
		expect(handler).toHaveBeenCalledTimes(11);

		// The half second left over from the last refill counts towards the next one.
		now = 2000;
		port.postMessage(bridge({ type, value: 'c' }));
		await flush();
		expect(handler).toHaveBeenCalledTimes(12);
	},
);

it('answers at most 10 ready messages in a burst', () => {
	jest.spyOn(Date, 'now').mockReturnValue(0);
	const { frame, postMessage } = renderIframe(iframe());

	postMessage.mockClear();
	for (let i = 0; i < 25; i++) {
		fromWindow(frame, bridge({ type: 'ready' }));
	}

	expect(postMessage).toHaveBeenCalledTimes(10);
});

it('stops listening to a port once the page sends ready again', async () => {
	const { frame, postMessage, value } = renderIframe(iframe());
	const first = connected(frame, postMessage);
	const second = connected(frame, postMessage);

	first.postMessage(bridge({ type: 'action', value: 'old' }));
	second.postMessage(bridge({ type: 'action', value: 'new' }));
	await waitFor(() => expect(value.action).toHaveBeenCalledTimes(1));
	await flush();

	expect(value.action).toHaveBeenCalledWith(expect.objectContaining({ value: 'new' }), undefined);
	expect(value.action).toHaveBeenCalledTimes(1);
});

it('resizes the frame within bounds', async () => {
	const { frame, postMessage } = renderIframe(iframe({ height: 200 }));
	expect(frame.style.height).toBe('200px');
	const port = connected(frame, postMessage);

	port.postMessage(bridge({ type: 'resize', height: 640 }));
	await waitFor(() => expect(frame.style.height).toBe('640px'));

	port.postMessage(bridge({ type: 'resize', height: 1 }));
	await waitFor(() => expect(frame.style.height).toBe('40px'));

	port.postMessage(bridge({ type: 'resize', height: 99999 }));
	await waitFor(() => expect(frame.style.height).toBe('4000px'));
});

it('fills its container and ignores resize requests when told to fill', async () => {
	const { frame, postMessage } = renderIframe(iframe({ height: 200 }), {}, { fill: true });
	expect(frame.style.height).toBe('100%');
	const port = connected(frame, postMessage);

	port.postMessage(bridge({ type: 'resize', height: 640 }));
	await flush();

	expect(frame.style.height).toBe('100%');
});

it.each([
	['http://page.example.com/board'],
	[`${workspaceOrigin}/board`],
	[`${workspaceOrigin}/api/apps/public/x`],
	['javascript:alert(1)'],
	['/relative'],
	['/api/apps/public/../../admin'],
])('does not load %s', (url) => {
	render(
		<MockedServerContext>
			<UiKitContext.Provider value={{ action: jest.fn(), values: {} }}>
				{contextualBarParser.render([iframe({ url })])}
			</UiKitContext.Provider>
		</MockedServerContext>,
	);

	expect(screen.queryByTitle('Task board')).not.toBeInTheDocument();
	expect(screen.getByText('Task board')).toBeInTheDocument();
});

it('does not load the public pages of another app', () => {
	render(
		<MockedServerContext>
			<UiKitContext.Provider value={{ action: jest.fn(), values: {}, appId: 'app-1' }}>
				{contextualBarParser.render([iframe({ url: '/api/apps/public/app-2/board' })])}
			</UiKitContext.Provider>
		</MockedServerContext>,
	);

	expect(screen.queryByTitle('Task board')).not.toBeInTheDocument();
});

describe('an app page from the workspace', () => {
	const appPage = () => iframe({ url: '/api/apps/public/app-1/board#tab=2', allow: ['camera'] });

	it('loads without its origin, without escaping popups or delegated features, and with a token in the fragment', () => {
		const { frame } = renderIframe(appPage());

		const src = new URL(frame.src);
		expect(`${src.origin}${src.pathname}`).toBe(`${workspaceOrigin}/api/apps/public/app-1/board`);
		expect(src.hash).toMatch(new RegExp(`^#tab=2&${UiKit.IFRAME_BRIDGE_TOKEN_PARAM}=[0-9a-f]{32}$`));
		expect(frame.getAttribute('sandbox')).not.toContain('allow-same-origin');
		expect(frame.getAttribute('sandbox')).not.toContain('allow-popups-to-escape-sandbox');
		expect(frame).not.toHaveAttribute('allow');
	});

	it('is connected only when it sends ready with its token, from the opaque origin', async () => {
		const { frame, postMessage, value } = renderIframe(appPage());

		expect(connect(frame, postMessage, { origin: 'null', token: null })).toBeUndefined();
		expect(connect(frame, postMessage, { origin: 'null', token: 'guess' })).toBeUndefined();
		expect(connect(frame, postMessage, { origin: workspaceOrigin })).toBeUndefined();

		const result = connect(frame, postMessage, { origin: 'null' });
		expect(result?.targetOrigin).toBe('*');

		result?.port.postMessage(bridge({ type: 'action', value: 1 }));
		await waitFor(() => expect(value.action).toHaveBeenCalledTimes(1));
	});

	it('gets a new token and a new frame when the URL changes, and the old page loses its port', async () => {
		const { frame, postMessage, value, getFrame, rerenderBlock } = renderIframe(appPage());
		const oldPort = connected(frame, postMessage, { origin: 'null' });

		rerenderBlock(iframe({ url: '/api/apps/public/app-1/other' }));
		const newFrame = getFrame();

		expect(newFrame).not.toBe(frame);
		expect(tokenOf(newFrame)).not.toBe(tokenOf(frame));

		oldPort.postMessage(bridge({ type: 'action', value: 1 }));
		await flush();
		expect(value.action).not.toHaveBeenCalled();
	});
});
