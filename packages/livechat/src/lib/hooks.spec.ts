/**
 * @jest-environment-options {"referrer":"https://host.example/"}
 */

import { ok } from 'node:assert/strict';
import { serialize, deserialize } from 'node:v8';

import { render } from 'preact';

import { store } from '../store';
import Hooks from './hooks';

jest.mock('../api', () => ({ Livechat: {} }));
jest.mock('./main', () => ({ loadConfig: jest.fn(), updateBusinessUnit: jest.fn() }));
jest.mock('./room', () => ({ loadMessages: jest.fn() }));
jest.mock('./triggers', () => ({ __esModule: true, default: {} }));
jest.mock('./customFields', () => ({ __esModule: true, default: { setCustomField: jest.fn() } }));

const host = document.createElement('iframe');
const origin = 'https://host.example';
const popoutState = () => ({ token: 'popout-token', iframe: store.state.iframe, customFieldsQueue: {} });

const objectShapedLikeElement = (text: string) => ({
	type: 'script',
	props: { children: text },
	constructor: undefined,
	key: undefined,
	ref: undefined,
	__k: null,
	__: null,
	__b: 0,
	__e: null,
	__d: undefined,
	__c: null,
	__h: null,
	__v: 0,
	__i: -1,
	__u: 0,
});

// `postMessage` clones with the structured clone algorithm, which keeps properties whose value is `undefined`.
const receive = async (fn: string, ...args: unknown[]) => {
	const data = deserialize(serialize({ src: 'rocketchat', fn, args }));
	window.dispatchEvent(new MessageEvent('message', { data, source: host.contentWindow, origin }));
	await Promise.resolve();
};

const renderedScripts = (child: unknown) => {
	const container = document.createElement('div');
	render(child as never, container);
	const count = container.querySelectorAll('script').length;
	render(null, container);
	return count;
};

beforeAll(() => {
	document.body.appendChild(host);
	window.opener = host.contentWindow;
	window.history.replaceState(null, '', '?mode=popout');
	Hooks.init();
});

afterAll(() => {
	Hooks.reset();
	window.history.replaceState(null, '', '/');
	window.opener = null;
	host.remove();
});

describe('messages received from other windows', () => {
	it.each([
		['syncState', (value: unknown) => ({ ...popoutState(), modal: value }), () => store.state.modal],
		[
			'syncState',
			(value: unknown) => ({ ...popoutState(), alerts: [{ id: 'a', children: value }] }),
			() => store.state.alerts?.[0]?.children,
		],
		[
			'syncState',
			(value: unknown) => ({ ...popoutState(), iframe: { ...store.state.iframe, theme: { title: value } } }),
			() => store.state.iframe.theme.title,
		],
		['setTheme', (value: unknown) => ({ offlineTitle: value }), () => store.state.iframe.theme?.offlineTitle],
	])('%s does not store data that renders as an element', async (fn, payload, read) => {
		await receive(fn, payload(objectShapedLikeElement('window.__injected = true')));

		expect(renderedScripts(read())).toBe(0);
	});

	it('keeps applying the state sent by the popout opener', async () => {
		const iframe = { ...store.state.iframe, visible: true, theme: { color: '#123456' }, guest: { name: 'Visitor' } };

		const { modal, alerts, minimized } = store.state;
		await receive('syncState', {
			token: 'popout-token',
			iframe,
			customFieldsQueue: { key: { value: 'v', overwrite: true } },
			modal: 'not synced',
			alerts: [{ id: 'new' }],
			minimized: !minimized,
		});

		expect(store.state.token).toBe('popout-token');
		expect(store.state.iframe).toEqual(iframe);
		expect(store.state.customFieldsQueue).toEqual({ key: { value: 'v', overwrite: true } });
		expect(store.state.modal).toBe(modal);
		expect(store.state.alerts).toBe(alerts);
		expect(store.state.minimized).toBe(minimized);
	});

	it.each([{ token: '' }, { token: 1 }, { iframe: null }, { iframe: [] }, { customFieldsQueue: undefined }, { customFieldsQueue: [] }])(
		'ignores malformed popout state: %p',
		async (invalid) => {
			const before = store.state;
			await receive('syncState', { ...popoutState(), ...invalid });
			expect(store.state).toBe(before);
		},
	);

	it('accepts regular commands but not popout state from the embedding parent', async () => {
		ok(host.contentWindow);
		const parent = jest.spyOn(window, 'parent', 'get').mockReturnValue(host.contentWindow);
		try {
			await receive('setTheme', { title: 'Embedded' });
			expect(store.state.iframe.theme.title).toBe('Embedded');
			const before = store.state;
			await receive('syncState', { ...popoutState(), token: 'different' });
			expect(store.state).toBe(before);
		} finally {
			parent.mockRestore();
		}
	});

	it('ignores unrelated senders and a different origin on the expected window', () => {
		const before = store.state;
		const data = { src: 'rocketchat', fn: 'setTheme', args: [{ title: 'Ignored' }] };
		const other = document.body.appendChild(document.createElement('iframe'));
		window.dispatchEvent(new MessageEvent('message', { data, origin, source: other.contentWindow }));
		other.remove();
		window.dispatchEvent(new MessageEvent('message', { data, origin: 'https://other.example', source: host.contentWindow }));
		expect(store.state).toBe(before);
	});

	it('keeps the existing visitor when registration data is missing', async () => {
		const before = store.state;
		await receive('registerGuest', undefined);
		await receive('registerGuest', null);
		expect(store.state).toBe(before);
	});

	it('ignores arguments that cannot be represented in JSON', async () => {
		const before = store.state;
		await receive('setTheme', { title: BigInt(1) });
		expect(store.state).toBe(before);
	});

	it('clears theme values sent as undefined without storing non-JSON values', async () => {
		await receive('setTheme', {
			guestBubbleBackgroundColor: 'rgb(186, 218, 85)',
			agentBubbleBackgroundColor: 'rgb(0, 100, 250)',
			background: 'rgb(186, 218, 85)',
		});
		await receive('setTheme', {
			guestBubbleBackgroundColor: undefined,
			agentBubbleBackgroundColor: undefined,
			background: undefined,
		});

		expect(store.state.iframe.theme).not.toHaveProperty('guestBubbleBackgroundColor');
		expect(store.state.iframe.theme).not.toHaveProperty('agentBubbleBackgroundColor');
		expect(store.state.iframe.theme).not.toHaveProperty('background');
	});

	it('ignores a message whose arguments are not a list', async () => {
		const before = store.state;

		const data = { src: 'rocketchat', fn: 'setTheme', args: { title: 'Ignored' } };
		window.dispatchEvent(new MessageEvent('message', { data, origin, source: host.contentWindow }));
		await Promise.resolve();

		expect(store.state).toBe(before);
	});
});
