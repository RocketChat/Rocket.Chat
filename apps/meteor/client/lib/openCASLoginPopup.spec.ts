import { openCASLoginPopup } from './openCASLoginPopup';

jest.mock('./absoluteUrl', () => ({
	absoluteUrl: (path: string) => `http://localhost/${path}`,
}));

jest.mock('./settings', () => ({
	settings: {
		peek: (id: string) => ({ CAS_login_url: 'https://sso.example.com/cas/login' })[id],
	},
}));

let popup: { closed: boolean; focus: jest.Mock };

const messageFromPopup = (
	data: unknown,
	{ origin = window.location.origin, source = popup as unknown }: { origin?: string; source?: unknown } = {},
) => {
	const event = new MessageEvent('message', { data, origin });
	Object.defineProperty(event, 'source', { value: source });
	window.dispatchEvent(event);
};

beforeEach(() => {
	jest.useFakeTimers();

	popup = { closed: false, focus: jest.fn() };
	jest.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
});

afterEach(() => {
	jest.useRealTimers();
	jest.restoreAllMocks();
});

describe('openCASLoginPopup', () => {
	it('should open the CAS login page for this workspace with the callback as the service', async () => {
		const login = openCASLoginPopup('callback-id');
		messageFromPopup({ type: 'rc-cas-login', credentialToken: 'server-token' });
		await login;

		const [url] = (window.open as jest.Mock).mock.calls[0];
		expect(new URL(url).searchParams.get('service')).toBe('http://localhost/_cas/callback-id');
	});

	it('should resolve with the login token the popup posts from this origin', async () => {
		const login = openCASLoginPopup('callback-id');

		messageFromPopup({ type: 'rc-cas-login', credentialToken: 'server-token' });

		await expect(login).resolves.toBe('server-token');
	});

	it('should ignore a message posted from another origin', async () => {
		const login = openCASLoginPopup('callback-id');

		messageFromPopup({ type: 'rc-cas-login', credentialToken: 'forged' }, { origin: 'https://evil.example.com' });
		popup.closed = true;
		await jest.advanceTimersByTimeAsync(1000);

		await expect(login).resolves.toBeUndefined();
	});

	it('should ignore a message that does not come from the popup', async () => {
		const login = openCASLoginPopup('callback-id');

		messageFromPopup({ type: 'rc-cas-login', credentialToken: 'forged' }, { source: window });
		popup.closed = true;
		await jest.advanceTimersByTimeAsync(1000);

		await expect(login).resolves.toBeUndefined();
	});

	it.each([
		['another type', { type: 'something-else', credentialToken: 'token' }],
		['no token', { type: 'rc-cas-login' }],
		['a token that is not a string', { type: 'rc-cas-login', credentialToken: 42 }],
		['no data', undefined],
	])('should ignore a message with %s', async (_name, data) => {
		const login = openCASLoginPopup('callback-id');

		messageFromPopup(data);
		popup.closed = true;
		await jest.advanceTimersByTimeAsync(1000);

		await expect(login).resolves.toBeUndefined();
	});

	it('should resolve without a token when the popup closes before the server hands one out', async () => {
		const login = openCASLoginPopup('callback-id');

		popup.closed = true;
		await jest.advanceTimersByTimeAsync(1000);

		await expect(login).resolves.toBeUndefined();
	});

	it('should still take the token when the popup closes itself right after posting it', async () => {
		const login = openCASLoginPopup('callback-id');

		popup.closed = true;
		await jest.advanceTimersByTimeAsync(150);
		messageFromPopup({ type: 'rc-cas-login', credentialToken: 'server-token' });

		await expect(login).resolves.toBe('server-token');
	});
});
