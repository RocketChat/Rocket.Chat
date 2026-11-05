import { shortcutRegistry } from './shortcutRegistry.js';

const flush = () => new Promise<void>((resolve) => queueMicrotask(resolve));

const press = (key: string, target: EventTarget = window) => {
	target.dispatchEvent(new KeyboardEvent('keydown', { key, code: `Key${key.toUpperCase()}`, bubbles: true }));
};

describe('shortcutRegistry', () => {
	it('lets a fallback answer only a press no other shortcut matched', async () => {
		const fallback = jest.fn();
		const letter = jest.fn();

		const unregister = [
			shortcutRegistry.registerShortcut({ key: 'KeyQ', handler: fallback, scope: 'workspace', ignoreInputs: false, fallback: true }),
			shortcutRegistry.registerShortcut({ key: 'z', handler: letter, scope: 'workspace', ignoreInputs: false }),
		];
		await flush();

		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', code: 'KeyQ', bubbles: true }));
		expect(letter).toHaveBeenCalledTimes(1);
		expect(fallback).not.toHaveBeenCalled();

		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'я', code: 'KeyQ', bubbles: true }));
		expect(fallback).toHaveBeenCalledTimes(1);

		unregister.forEach((fn) => fn());
		await flush();
	});

	it('keeps a fallback out of a press an ordinary shortcut spelled the same way answers', async () => {
		const fallback = jest.fn();
		const ordinary = jest.fn();

		const unregister = [
			shortcutRegistry.registerShortcut({ key: 'KeyQ', handler: fallback, scope: 'workspace', ignoreInputs: false, fallback: true }),
			shortcutRegistry.registerShortcut({ key: 'KeyQ', handler: ordinary, scope: 'workspace', ignoreInputs: false }),
		];
		await flush();

		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'q', code: 'KeyQ', bubbles: true }));
		expect(ordinary).toHaveBeenCalledTimes(1);
		expect(fallback).not.toHaveBeenCalled();

		unregister.forEach((fn) => fn());
		await flush();
	});

	it('answers a key coming up in the middle of a composition', async () => {
		const down = jest.fn();
		const up = jest.fn();

		const unregister = [
			shortcutRegistry.registerShortcut({ key: 'u', handler: down, scope: 'workspace', ignoreInputs: false }),
			shortcutRegistry.registerShortcut({ key: 'u', event: 'keyup', handler: up, scope: 'workspace', ignoreInputs: false }),
		];
		await flush();

		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'u', code: 'KeyU', bubbles: true, isComposing: true }));
		window.dispatchEvent(new KeyboardEvent('keyup', { key: 'u', code: 'KeyU', bubbles: true, isComposing: true }));
		expect(down).not.toHaveBeenCalled();
		expect(up).toHaveBeenCalledTimes(1);

		unregister.forEach((fn) => fn());
		await flush();
	});

	it('answers a key coming up only for the shortcuts that asked for it', async () => {
		const down = jest.fn();
		const up = jest.fn();

		const unregister = [
			shortcutRegistry.registerShortcut({ key: 'u', handler: down, scope: 'workspace', ignoreInputs: false }),
			shortcutRegistry.registerShortcut({ key: 'u', event: 'keyup', handler: up, scope: 'workspace', ignoreInputs: false }),
		];
		await flush();

		press('u');
		expect(down).toHaveBeenCalledTimes(1);
		expect(up).not.toHaveBeenCalled();

		window.dispatchEvent(new KeyboardEvent('keyup', { key: 'u', code: 'KeyU', bubbles: true }));
		expect(down).toHaveBeenCalledTimes(1);
		expect(up).toHaveBeenCalledTimes(1);

		unregister.forEach((fn) => fn());
		await flush();
	});

	it('hears a key come up inside a widget that keeps the event to itself', async () => {
		const up = jest.fn();
		const widget = document.body.appendChild(document.createElement('div'));
		widget.addEventListener('keyup', (event) => event.stopPropagation());

		const unregister = shortcutRegistry.registerShortcut({
			key: 'u',
			event: 'keyup',
			handler: up,
			scope: 'workspace',
			ignoreInputs: false,
		});
		await flush();

		widget.dispatchEvent(new KeyboardEvent('keyup', { key: 'u', code: 'KeyU', bubbles: true }));
		expect(up).toHaveBeenCalledTimes(1);

		widget.remove();
		unregister();
		await flush();
	});

	it('global handlers shadow same-key handlers in other scopes', async () => {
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
		expect(global).toHaveBeenCalledTimes(1);
		expect(workspace).not.toHaveBeenCalled();
		expect(conference).not.toHaveBeenCalled();

		const popScope = shortcutRegistry.pushScope('conference');
		await flush();

		press('a');
		expect(global).toHaveBeenCalledTimes(2);
		expect(conference).not.toHaveBeenCalled();

		popScope();
		await flush();

		unregister.forEach((fn) => fn());
		await flush();
	});

	it('runs both active scope and global when keys differ', async () => {
		const workspace = jest.fn();
		const global = jest.fn();

		const unregister = [
			shortcutRegistry.registerShortcut({ key: 'x', handler: workspace, scope: 'workspace', ignoreInputs: false }),
			shortcutRegistry.registerShortcut({ key: 'y', handler: global, scope: 'global', ignoreInputs: false }),
		];
		await flush();

		press('x');
		expect(workspace).toHaveBeenCalledTimes(1);

		press('y');
		expect(global).toHaveBeenCalledTimes(1);

		unregister.forEach((fn) => fn());
		await flush();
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

	it('global handlers shadow workspace handlers for the same key', async () => {
		const workspace = jest.fn();
		const global = jest.fn();

		const unregister = [
			shortcutRegistry.registerShortcut({ key: 'f', handler: workspace, scope: 'workspace', ignoreInputs: false }),
			shortcutRegistry.registerShortcut({ key: 'f', handler: global, scope: 'global', ignoreInputs: false }),
		];
		await flush();

		press('f');
		expect(global).toHaveBeenCalledTimes(1);
		expect(workspace).not.toHaveBeenCalled();

		unregister.forEach((fn) => fn());
		await flush();
	});
});
