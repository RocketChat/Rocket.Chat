/**
 * @jest-environment-options {"url": "https://workspace.example.com/channel/general"}
 */
import { MockedServerContext } from '@rocket.chat/mock-providers';
import * as UiKit from '@rocket.chat/ui-kit';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ContextType } from 'react';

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

const renderIframe = (block: UiKit.IframeBlock, context: Partial<ContextType<typeof UiKitContext>> = {}) => {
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
			<UiKitContext.Provider value={value}>{contextualBarParser.render([b])}</UiKitContext.Provider>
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

const fromPage = (frame: HTMLIFrameElement, data: unknown, origin = pageOrigin) =>
	act(() => {
		window.dispatchEvent(new MessageEvent('message', { data, origin, source: frame.contentWindow }));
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

it('ignores messages from other origins, unrelated messages and oversized values', () => {
	const { frame, value } = renderIframe(iframe());

	fromPage(frame, bridge({ type: 'action', value: 1 }), 'https://evil.example.com');
	fromPage(frame, { type: 'action', value: 1 });
	fromPage(frame, bridge({ type: 'action', value: 'x'.repeat(UiKit.IFRAME_BRIDGE_MAX_VALUE_LENGTH + 1) }));

	expect(value.action).not.toHaveBeenCalled();
});

it('does not talk to the app without an actionId', () => {
	const { frame, value } = renderIframe(iframe({ actionId: undefined }));

	fromPage(frame, bridge({ type: 'action', value: 1 }));

	expect(value.action).not.toHaveBeenCalled();
});

it('drops actions from a page that floods the bridge', () => {
	const { frame, value } = renderIframe(iframe());

	for (let i = 0; i < 25; i++) {
		fromPage(frame, bridge({ type: 'action', value: i }));
	}

	expect(value.action).toHaveBeenCalledTimes(10);
});

it('resizes the frame within bounds', () => {
	const { frame } = renderIframe(iframe({ height: 200 }));
	expect(frame.style.height).toBe('200px');

	fromPage(frame, bridge({ type: 'resize', height: 640 }));
	expect(frame.style.height).toBe('640px');

	fromPage(frame, bridge({ type: 'resize', height: 1 }));
	expect(frame.style.height).toBe('40px');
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
