import type { ISearchIndexBackend } from '@rocket.chat/desktop-api';

import { getSearchIndexBackend, searchIndexMethods } from './desktopSearchIndexBackend';

const createBridge = () =>
	Object.fromEntries(
		searchIndexMethods.map((method) => [method, jest.fn(async () => `${method} result`)]),
	) as unknown as jest.Mocked<ISearchIndexBackend>;

const setDesktop = (desktop: unknown) => {
	(window as { RocketChatDesktop?: unknown }).RocketChatDesktop = desktop;
};

afterEach(() => {
	setDesktop(undefined);
});

describe('getSearchIndexBackend', () => {
	it('returns no backend outside the desktop app', () => {
		expect(getSearchIndexBackend()).toBeUndefined();
	});

	it('returns no backend when the desktop app has no E2EE search bridge', () => {
		setDesktop({ setBadge: jest.fn() });

		expect(getSearchIndexBackend()).toBeUndefined();
	});

	it('returns the bridge itself, also a frozen one, when it has every needed member', () => {
		const bridge = Object.freeze(createBridge());
		setDesktop(Object.freeze({ e2eeSearch: bridge }));

		expect(getSearchIndexBackend()).toBe(bridge);
	});

	it('does not need stats or wipe, which the web client does not call', () => {
		const bridge = createBridge();
		setDesktop({ e2eeSearch: bridge });

		expect(bridge).not.toHaveProperty('stats');
		expect(bridge).not.toHaveProperty('wipe');
		expect(getSearchIndexBackend()).toBe(bridge);
	});

	it.each(searchIndexMethods)('returns no backend when the bridge has no %s', (method) => {
		const { [method]: _missing, ...bridge } = createBridge();
		setDesktop({ e2eeSearch: bridge });

		expect(getSearchIndexBackend()).toBeUndefined();
	});

	it('reads the bridge again on each call, so a desktop reload of the bridge is seen', () => {
		setDesktop({ e2eeSearch: createBridge() });
		expect(getSearchIndexBackend()).toBeDefined();

		setDesktop({});
		expect(getSearchIndexBackend()).toBeUndefined();
	});
});
