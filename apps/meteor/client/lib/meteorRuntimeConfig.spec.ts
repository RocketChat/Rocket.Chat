const loadModule = (): typeof import('./meteorRuntimeConfig') => {
	let loaded: typeof import('./meteorRuntimeConfig') | undefined;
	jest.isolateModules(() => {
		loaded = jest.requireActual('./meteorRuntimeConfig');
	});
	return loaded as typeof import('./meteorRuntimeConfig');
};

const renderBlock = (config: unknown) => {
	const block = document.createElement('script');
	block.type = 'application/json';
	block.id = 'rc-runtime-config';
	block.textContent = JSON.stringify(config);
	document.body.appendChild(block);
};

afterEach(() => {
	document.getElementById('rc-runtime-config')?.remove();
	delete (globalThis as { __meteor_runtime_config__?: unknown }).__meteor_runtime_config__;
});

describe('meteorRuntimeConfig', () => {
	it('reads the JSON data block the server renders', () => {
		renderBlock({
			ROOT_URL: 'https://chat.example.com/chat/',
			ROOT_URL_PATH_PREFIX: '/chat',
			isModern: true,
			autoupdate: { versions: { 'web.browser': { versionRefreshable: 'a', versionNonRefreshable: 'b' } } },
		});
		const config = loadModule();

		expect(config.getRootUrl()).toBe('https://chat.example.com/chat/');
		expect(config.getRootUrlPathPrefix()).toBe('/chat');
		expect(config.getClientBuild()).toEqual({ arch: 'web.browser', versionRefreshable: 'a', versionNonRefreshable: 'b' });
	});

	it('prefers the data block over the global', () => {
		renderBlock({ ROOT_URL: 'https://block.example.com/', ROOT_URL_PATH_PREFIX: '' });
		Object.assign(globalThis, { __meteor_runtime_config__: { ROOT_URL: 'https://global.example.com/', ROOT_URL_PATH_PREFIX: '/g' } });

		expect(loadModule().getRootUrl()).toBe('https://block.example.com/');
	});

	it('falls back to the global a page built elsewhere defines', () => {
		Object.assign(globalThis, {
			__meteor_runtime_config__: { ROOT_URL: 'https://desktop.example.com/sub/', ROOT_URL_PATH_PREFIX: '/sub' },
		});
		const config = loadModule();

		expect(config.getRootUrl()).toBe('https://desktop.example.com/sub/');
		expect(config.getRootUrlPathPrefix()).toBe('/sub');
		expect(config.getClientBuild()).toBeUndefined();
	});

	it('has no config when the page carries neither', () => {
		const config = loadModule();

		expect(config.getRootUrl()).toBeUndefined();
		expect(config.getRootUrlPathPrefix()).toBe('');
	});

	it('keeps a ROOT_URL change in the config it read', () => {
		renderBlock({ ROOT_URL: 'https://old.example.com/', ROOT_URL_PATH_PREFIX: '' });
		const config = loadModule();

		config.setRootUrl('https://new.example.com/');

		expect(config.getRootUrl()).toBe('https://new.example.com/');
	});
});
