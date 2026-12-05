const mockCreate = jest.fn(() => ({ rest: { use: jest.fn() } }));

jest.mock('@rocket.chat/ddp-client', () => ({ LivechatClientImpl: { create: mockCreate } }), { virtual: true });

const originalUrl = window.location.href;
const originalServerUrl = Object.getOwnPropertyDescriptor(window, 'SERVER_URL');

beforeEach(() => {
	mockCreate.mockClear();
	Object.defineProperty(window, 'SERVER_URL', { configurable: true, value: undefined });
});

afterEach(() => {
	window.history.replaceState(null, '', originalUrl);
	if (originalServerUrl) {
		Object.defineProperty(window, 'SERVER_URL', originalServerUrl);
	} else {
		Reflect.deleteProperty(window, 'SERVER_URL');
	}
});

describe('livechat API server URL', () => {
	it.each([
		['?serverUrl=http://chat.example', 'ws://chat.example', false],
		['?serverUrl=https%3A%2F%2Fchat.example%2Fpath', 'wss://chat.example/path', true],
		['?serverUrl=', '', false],
	])('connects using %s', async (search, expectedUrl, secure) => {
		window.history.replaceState(null, '', search);
		// The API reads the URL when its module loads.
		await jest.isolateModulesAsync(async () => {
			const api = await import('./api');
			expect(api.useSsl).toBe(secure);
		});
		expect(mockCreate).toHaveBeenCalledWith(expectedUrl);
	});

	it('prefers the configured server URL to the query', async () => {
		window.history.replaceState(null, '', '?serverUrl=http://other.example');
		Object.defineProperty(window, 'SERVER_URL', { configurable: true, value: 'https://configured.example' });
		// The API reads the URL when its module loads.
		await jest.isolateModulesAsync(async () => {
			const api = await import('./api');
			expect(api.useSsl).toBe(true);
		});
		expect(mockCreate).toHaveBeenCalledWith('wss://configured.example');
	});
});
