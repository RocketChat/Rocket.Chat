import { serialize, deserialize } from 'node:v8';

import { render } from 'preact';

import { store } from '../store';
import Hooks from './hooks';

jest.mock('../api', () => ({ Livechat: {} }));
jest.mock('./main', () => ({ loadConfig: jest.fn(), updateBusinessUnit: jest.fn() }));
jest.mock('./room', () => ({ loadMessages: jest.fn() }));
jest.mock('./triggers', () => ({ __esModule: true, default: {} }));
jest.mock('./customFields', () => ({ __esModule: true, default: { setCustomField: jest.fn() } }));
jest.mock('./parentCall', () => ({ parentCall: jest.fn() }));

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
	window.dispatchEvent(new MessageEvent('message', { data: deserialize(serialize({ src: 'rocketchat', fn, args })) }));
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
	Hooks.init();
});

afterAll(() => {
	Hooks.reset();
});

describe('messages received from other windows', () => {
	it.each([
		['syncState', (value: unknown) => ({ modal: value }), () => store.state.modal],
		['syncState', (value: unknown) => ({ alerts: [{ id: 'a', children: value }] }), () => store.state.alerts?.[0]?.children],
		['syncState', (value: unknown) => ({ iframe: { theme: { title: value } } }), () => store.state.iframe.theme?.title],
		['setTheme', (value: unknown) => ({ offlineTitle: value }), () => store.state.iframe.theme?.offlineTitle],
	])('%s does not store data that renders as an element', async (fn, payload, read) => {
		await receive(fn, payload(objectShapedLikeElement('window.__injected = true')));

		expect(renderedScripts(read())).toBe(0);
	});

	it('keeps applying the state sent by the popout opener', async () => {
		const iframe = { ...store.state.iframe, visible: true, theme: { color: '#123456' }, guest: { name: 'Visitor' } };

		await receive('syncState', { token: 'popout-token', iframe, customFieldsQueue: { key: { value: 'v', overwrite: true } } });

		expect(store.state.token).toBe('popout-token');
		expect(store.state.iframe).toEqual(iframe);
		expect(store.state.customFieldsQueue).toEqual({ key: { value: 'v', overwrite: true } });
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

		window.dispatchEvent(new MessageEvent('message', { data: { src: 'rocketchat', fn: 'syncState', args: { modal: 'x' } } }));
		await Promise.resolve();

		expect(store.state).toBe(before);
	});
});
