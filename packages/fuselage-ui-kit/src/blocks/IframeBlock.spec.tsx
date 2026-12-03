/**
 * @jest-environment-options {"url": "https://workspace.example.com/channel/general"}
 */
import { MockedServerContext } from '@rocket.chat/mock-providers';
import * as UiKit from '@rocket.chat/ui-kit';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ContextType } from 'react';

import IframeBlock from './IframeBlock';
import { UiKitContext } from '../contexts/UiKitContext';
import { contextualBarParser } from '../surfaces';

const pageOrigin = 'https://page.example.com';

const iframe = (overrides: Partial<UiKit.IframeBlock> = {}): UiKit.IframeBlock => ({
	type: 'iframe',
	blockId: 'board',
	actionId: 'board-action',
	url: `${pageOrigin}/board`,
	title: 'Task board',
	data: { tasks: 1 },
	...overrides,
});

afterEach(() => {
	jest.useRealTimers();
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
	const frame = screen.getByTitle('Task board') as HTMLIFrameElement;
	if (!frame.contentWindow) {
		throw new Error('frame has no window');
	}
	const postMessage = jest.spyOn(frame.contentWindow, 'postMessage').mockImplementation(() => undefined);

	return { ...view, value, frame, postMessage, rerenderBlock: (b: UiKit.IframeBlock) => view.rerender(ui(b)) };
};

const fromPage = (frame: HTMLIFrameElement, data: unknown, origin = pageOrigin, source: Window | null = frame.contentWindow) =>
	act(() => {
		window.dispatchEvent(new MessageEvent('message', { data, origin, source }));
	});

const bridge = (message: Record<string, unknown>) => ({ source: UiKit.IFRAME_BRIDGE_SOURCE, ...message });

it('loads the page in a sandboxed frame', () => {
	const { frame } = renderIframe(iframe({ allow: ['clipboard-write', 'fullscreen'] }));

	expect(frame).toHaveAttribute('src', `${pageOrigin}/board`);
	expect(frame.getAttribute('sandbox')).toContain('allow-scripts');
	expect(frame).toHaveAttribute('allow', 'clipboard-write; fullscreen');
});

it('posts data with its context when the page is ready, only to the page origin', () => {
	const { frame, postMessage } = renderIframe(iframe());
	postMessage.mockClear();

	fromPage(frame, bridge({ type: 'ready' }));

	expect(postMessage).toHaveBeenCalledWith(
		{
			source: UiKit.IFRAME_BRIDGE_SOURCE,
			type: 'data',
			data: { tasks: 1 },
			context: { appId: 'app-1', blockId: 'board', actionId: 'board-action', viewId: 'view-1', rid: 'room-1' },
		},
		pageOrigin,
	);
});

it('posts data again only when the app sends a different value', () => {
	const { postMessage, rerenderBlock } = renderIframe(iframe());
	postMessage.mockClear();

	rerenderBlock(iframe({ data: { tasks: 1 } }));
	expect(postMessage).not.toHaveBeenCalled();

	rerenderBlock(iframe({ data: { tasks: 2 } }));
	expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'data', data: { tasks: 2 } }), pageOrigin);
});

it('sends page actions to the app as block actions without touching the view state', () => {
	const { frame, value } = renderIframe(iframe());

	fromPage(frame, bridge({ type: 'action', value: { move: 3 } }));

	const params = { blockId: 'board', appId: 'app-1', actionId: 'board-action', value: { move: 3 }, viewId: 'view-1' };
	expect(value.action).toHaveBeenCalledWith(params, undefined);
	expect(value.updateState).not.toHaveBeenCalled();
});

it('stores page state without notifying the app', () => {
	const { frame, value } = renderIframe(iframe());

	fromPage(frame, bridge({ type: 'state', value: 'draft' }));

	expect(value.updateState).toHaveBeenCalledWith(expect.objectContaining({ value: 'draft' }), undefined);
	expect(value.action).not.toHaveBeenCalled();
});

it('ignores messages from other origins, other windows, unrelated messages and oversized values', () => {
	const { frame, value } = renderIframe(iframe());

	fromPage(frame, bridge({ type: 'action', value: 1 }), 'https://evil.example.com');
	fromPage(frame, bridge({ type: 'action', value: 1 }), pageOrigin, window);
	fromPage(frame, { type: 'action', value: 1 });
	fromPage(frame, bridge({ type: 'action', value: 'x'.repeat(UiKit.IFRAME_BRIDGE_MAX_VALUE_BYTES + 1) }));
	// Fewer characters than the limit, but more bytes once encoded.
	fromPage(frame, bridge({ type: 'action', value: 'é'.repeat(UiKit.IFRAME_BRIDGE_MAX_VALUE_BYTES / 2 + 1) }));

	expect(value.action).not.toHaveBeenCalled();
});

it('ignores oversized state', () => {
	const { frame, value } = renderIframe(iframe());

	fromPage(frame, bridge({ type: 'state', value: 'x'.repeat(UiKit.IFRAME_BRIDGE_MAX_VALUE_BYTES + 1) }));

	expect(value.updateState).not.toHaveBeenCalled();
});

it('does not talk to the app without an actionId', () => {
	const { frame, value } = renderIframe(iframe({ actionId: undefined }));

	fromPage(frame, bridge({ type: 'action', value: 1 }));
	fromPage(frame, bridge({ type: 'state', value: 1 }));

	expect(value.action).not.toHaveBeenCalled();
	expect(value.updateState).not.toHaveBeenCalled();
});

it('falls back to the actionId, then to "iframe", for an empty blockId', () => {
	const { frame, value } = renderIframe(iframe({ blockId: '' }));

	fromPage(frame, bridge({ type: 'action', value: 1 }));

	expect(value.action).toHaveBeenCalledWith(expect.objectContaining({ blockId: 'board-action' }), undefined);
});

it.each(['action', 'state'] as const)('drops %s messages from a page that floods the bridge, then lets one through per second', (type) => {
	jest.useFakeTimers({ now: 0 });
	const { frame, value } = renderIframe(iframe());
	const handler = type === 'action' ? value.action : value.updateState;

	for (let i = 0; i < 25; i++) {
		fromPage(frame, bridge({ type, value: i }));
	}
	expect(handler).toHaveBeenCalledTimes(10);

	jest.setSystemTime(1500);
	fromPage(frame, bridge({ type, value: 'a' }));
	fromPage(frame, bridge({ type, value: 'b' }));
	expect(handler).toHaveBeenCalledTimes(11);

	// The half second left over from the last refill counts towards the next one.
	jest.setSystemTime(2000);
	fromPage(frame, bridge({ type, value: 'c' }));
	expect(handler).toHaveBeenCalledTimes(12);
});

it('resizes the frame within bounds', () => {
	const { frame } = renderIframe(iframe({ height: 200 }));
	expect(frame.style.height).toBe('200px');

	fromPage(frame, bridge({ type: 'resize', height: 640 }));
	expect(frame.style.height).toBe('640px');

	fromPage(frame, bridge({ type: 'resize', height: 1 }));
	expect(frame.style.height).toBe('40px');

	fromPage(frame, bridge({ type: 'resize', height: 99999 }));
	expect(frame.style.height).toBe('4000px');
});

it('fills its container and ignores resize requests when told to fill', () => {
	const { frame } = renderIframe(iframe({ height: 200 }), {}, { fill: true });
	expect(frame.style.height).toBe('100%');

	fromPage(frame, bridge({ type: 'resize', height: 640 }));
	expect(frame.style.height).toBe('100%');
});

it.each([
	['http://page.example.com/board'],
	['https://workspace.example.com/board'],
	['https://workspace.example.com/api/apps/public/x'],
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

it('fires the load handler to post data', () => {
	const { frame, postMessage } = renderIframe(iframe());
	postMessage.mockClear();

	fireEvent.load(frame);

	expect(postMessage).toHaveBeenCalledTimes(1);
});

it('loads an app page from the workspace without its origin and talks to it as an opaque origin', () => {
	const { frame, value, postMessage } = renderIframe(iframe({ url: '/api/apps/public/app-1/board' }));

	expect(frame).toHaveAttribute('src', 'https://workspace.example.com/api/apps/public/app-1/board');
	expect(frame.getAttribute('sandbox')).not.toContain('allow-same-origin');

	postMessage.mockClear();
	fromPage(frame, bridge({ type: 'ready' }), 'null');
	expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'data' }), '*');

	fromPage(frame, bridge({ type: 'action', value: 1 }), 'https://workspace.example.com');
	expect(value.action).not.toHaveBeenCalled();
	fromPage(frame, bridge({ type: 'action', value: 1 }), 'null');
	expect(value.action).toHaveBeenCalledTimes(1);
});

it('does not delegate browser features to an app page, whose origin is opaque', () => {
	const { frame } = renderIframe(iframe({ url: '/api/apps/public/app-1/board', allow: ['camera'] }));

	expect(frame).not.toHaveAttribute('allow');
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

it('closes the bridge of an app page once the frame navigates to another document', () => {
	const { frame, value, postMessage } = renderIframe(iframe({ url: '/api/apps/public/app-1/board' }));

	fireEvent.load(frame);
	fromPage(frame, bridge({ type: 'action', value: 1 }), 'null');
	expect(value.action).toHaveBeenCalledTimes(1);

	postMessage.mockClear();
	fireEvent.load(frame);
	expect(postMessage).not.toHaveBeenCalled();

	fromPage(frame, bridge({ type: 'ready' }), 'null');
	fromPage(frame, bridge({ type: 'action', value: 2 }), 'null');
	expect(postMessage).not.toHaveBeenCalled();
	expect(value.action).toHaveBeenCalledTimes(1);
});

it('keeps the bridge of a page with its own origin across loads, since its origin is checked', () => {
	const { frame, postMessage } = renderIframe(iframe());

	fireEvent.load(frame);
	postMessage.mockClear();
	fireEvent.load(frame);

	expect(postMessage).toHaveBeenCalledTimes(1);
});
