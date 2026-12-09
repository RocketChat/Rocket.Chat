import { shortcutRegistry } from './shortcutRegistry';

const flush = () => new Promise<void>((resolve) => queueMicrotask(resolve));

const press = (key: string, target: EventTarget = window) => {
	target.dispatchEvent(new KeyboardEvent('keydown', { key, code: `Key${key.toUpperCase()}`, bubbles: true }));
};

describe('shortcutRegistry', () => {
	it('runs handlers of the active scope and global, but not other scopes', async () => {
		const workspace = jest.fn();
		const conference = jest.fn();
		const global = jest.fn();

		const unregister = [
			shortcutRegistry.registerShortcut({ key: 'a', handler: workspace, scope: 'workspace', ignoreInputs: false }),
			shortcutRegistry.registerShortcut({ key: 'a', handler: conference, scope: 'conference', ignoreInputs: false }),
			shortcutRegistry.registerShortcut({ key: 'a', handler: global, scope: 'global', ignoreInputs: false }),
		];
		await flush();

		press('a');
		expect(workspace).toHaveBeenCalledTimes(1);
		expect(global).toHaveBeenCalledTimes(1);
		expect(conference).not.toHaveBeenCalled();

		const popScope = shortcutRegistry.pushScope('conference');
		await flush();

		press('a');
		expect(conference).toHaveBeenCalledTimes(1);
		expect(workspace).toHaveBeenCalledTimes(1);

		popScope();
		await flush();

		unregister.forEach((fn) => fn());
		await flush();

		press('a');
		expect(global).toHaveBeenCalledTimes(2);
	});

	it('skips inputs only when ignoreInputs is set', async () => {
		const ignoring = jest.fn();
		const handling = jest.fn();
		const input = document.createElement('input');
		document.body.appendChild(input);

		const unregister = [
			shortcutRegistry.registerShortcut({ key: 'b', handler: ignoring, scope: 'workspace', ignoreInputs: true }),
			shortcutRegistry.registerShortcut({ key: 'b', handler: handling, scope: 'workspace', ignoreInputs: false }),
		];
		await flush();

		press('b', input);
		expect(ignoring).not.toHaveBeenCalled();
		expect(handling).toHaveBeenCalledTimes(1);

		unregister.forEach((fn) => fn());
		await flush();
		input.remove();
	});

	it('removes window listener when all shortcuts unregister', async () => {
		const spy = jest.spyOn(window, 'removeEventListener');
		const unregister = shortcutRegistry.registerShortcut({ key: 'c', handler: jest.fn(), scope: 'workspace', ignoreInputs: false });
		await flush();

		unregister();
		await flush();

		expect(spy).toHaveBeenCalledWith('keydown', expect.any(Function));
		spy.mockRestore();
	});

	it('handles duplicate scope push/pop correctly', async () => {
		const handler = jest.fn();
		const unregister = shortcutRegistry.registerShortcut({ key: 'd', handler, scope: 'workspace', ignoreInputs: false });
		await flush();

		const pop1 = shortcutRegistry.pushScope('conference');
		const pop2 = shortcutRegistry.pushScope('conference');
		await flush();

		press('d');
		expect(handler).not.toHaveBeenCalled();

		pop2();
		await flush();

		expect(shortcutRegistry.getSnapshot().activeScope).toBe('conference');

		pop1();
		await flush();

		expect(shortcutRegistry.getSnapshot().activeScope).toBe('workspace');
		press('d');
		expect(handler).toHaveBeenCalledTimes(1);

		unregister();
		await flush();
	});

	it('chains multiple handlers for the same key', async () => {
		const order: number[] = [];
		const unregister = [
			shortcutRegistry.registerShortcut({ key: 'e', handler: () => order.push(1), scope: 'workspace', ignoreInputs: false }),
			shortcutRegistry.registerShortcut({ key: 'e', handler: () => order.push(2), scope: 'workspace', ignoreInputs: false }),
		];
		await flush();

		press('e');
		expect(order).toEqual([1, 2]);

		unregister.forEach((fn) => fn());
		await flush();
	});
});
