import { shortcutRegistry } from '@rocket.chat/ui-client';
import { act, fireEvent, renderHook } from '@testing-library/react';

import { usePanelShortcuts } from './usePanelShortcuts.js';

const press = (init: KeyboardEventInit) =>
	fireEvent(window, new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ctrlKey: true, altKey: true, ...init }));

// The key bindings are applied a microtask after they are registered.
const setup = async () => {
	const togglePanel = jest.fn();
	renderHook(() => usePanelShortcuts(togglePanel));
	await act(async () => undefined);
	return togglePanel;
};

let leaveScope: () => void;

beforeEach(() => {
	leaveScope = shortcutRegistry.pushScope('conference');
});

afterEach(() => {
	leaveScope();
});

describe('usePanelShortcuts', () => {
	it('shows or hides the chat with Ctrl+Alt+C', async () => {
		const togglePanel = await setup();

		press({ key: 'c', code: 'KeyC' });

		expect(togglePanel.mock.calls).toEqual([['chat']]);
	});

	it('shows or hides the participants with Ctrl+Alt+P', async () => {
		const togglePanel = await setup();

		press({ key: 'p', code: 'KeyP' });

		expect(togglePanel.mock.calls).toEqual([['members']]);
	});

	it('does nothing outside the conference window', async () => {
		leaveScope();
		const togglePanel = await setup();

		press({ key: 'c', code: 'KeyC' });

		expect(togglePanel).not.toHaveBeenCalled();
	});
});
