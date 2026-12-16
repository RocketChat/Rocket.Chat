import type { ComponentChildren } from 'preact';

jest.mock('react-i18next', () => ({ I18nextProvider: ({ children }: { children: ComponentChildren }) => <>{children}</> }));
jest.mock('./App', () => ({ __esModule: true, default: () => <div>chat</div> }));
jest.mock('../../providers/SDKProvider', () => ({
	__esModule: true,
	default: ({ serverURL, children }: { serverURL: unknown; children: ComponentChildren }) => (
		<div data-sdk-url={JSON.stringify(serverURL)}>{children}</div>
	),
}));
jest.mock('../../providers/ServerProvider', () => ({
	__esModule: true,
	default: ({ serverURL, children }: { serverURL: unknown; children: ComponentChildren }) => (
		<div data-server-url={JSON.stringify(serverURL)}>{children}</div>
	),
}));
jest.mock('../../store', () => ({
	Provider: ({ children }: { children: ComponentChildren }) => <>{children}</>,
	Consumer: ({ children }: { children: (state: object) => ComponentChildren }) => children({}),
}));

const originalUrl = window.location.href;
const originalServerUrl = Object.getOwnPropertyDescriptor(window, 'SERVER_URL');
let root: HTMLElement;
let unmount: (() => void) | undefined;

beforeEach(() => {
	root = document.body.appendChild(document.createElement('div'));
	Object.defineProperty(window, 'SERVER_URL', { configurable: true, value: undefined });
});

afterEach(() => {
	unmount?.();
	unmount = undefined;
	root.remove();
	window.history.replaceState(null, '', originalUrl);
	if (originalServerUrl) {
		Object.defineProperty(window, 'SERVER_URL', originalServerUrl);
	} else {
		Reflect.deleteProperty(window, 'SERVER_URL');
	}
});

describe('app server URL', () => {
	it.each([
		['?serverUrl=http://chat.example', 'http://chat.example'],
		['?serverUrl=https%3A%2F%2Fchat.example%2Fpath', 'https://chat.example/path'],
		['?serverUrl=', ''],
		['?serverUrl', null],
		['?serverUrl=https://one.example&serverUrl=https://two.example', ['https://one.example', 'https://two.example']],
	])('passes %s to both providers', async (search, expected) => {
		window.history.replaceState(null, '', search);
		// The connector reads the URL when its module loads.
		await jest.isolateModulesAsync(async () => {
			const preact = await import('preact');
			const { default: Connector } = await import('./index');
			preact.render(<Connector />, root);
			unmount = () => preact.render(null, root);
		});
		expect(root.querySelector('[data-sdk-url]')?.getAttribute('data-sdk-url')).toBe(JSON.stringify(expected));
		expect(root.querySelector('[data-server-url]')?.getAttribute('data-server-url')).toBe(JSON.stringify(expected));
	});
});
