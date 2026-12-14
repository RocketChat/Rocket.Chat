import { mockAppRoot } from '@rocket.chat/mock-providers';
import { shortcutRegistry } from '@rocket.chat/ui-client';
import { act, fireEvent, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';

import { useCallShortcuts } from './useCallShortcuts.js';
import { callPreferencesStorageKey } from '../../hooks/useCallDevicesInitialState.js';
import { usePanelShortcuts } from '../../hooks/usePanelShortcuts.js';
import type { CallActions, CallState } from '../context.js';
import { CallActionsProvider, CallStateProvider } from '../context.js';

const actions: jest.Mocked<CallActions> = {
	toggleMic: jest.fn(),
	pushToTalk: jest.fn(),
	toggleCamera: jest.fn(),
	toggleScreenShare: jest.fn(),
	toggleScreenAudio: jest.fn(),
	toggleHand: jest.fn(),
	sendReaction: jest.fn(),
	muteParticipant: jest.fn(),
	leave: jest.fn(),
};

const buildState = (muted: boolean): CallState => ({
	self: {
		id: 'john.doe',
		displayName: 'John Doe',
		muted,
		cameraOn: false,
		screenSharing: false,
		handRaised: false,
		speakingWhileMuted: false,
	},
	remoteParticipants: [],
	raisedHands: [],
	activeReactions: [],
	startedAt: new Date(),
	connectionState: 'connected',
});

// The key bindings are applied a microtask after they are registered.
const setup = async ({
	muted = true,
	pushToTalk = false,
	togglePanel = jest.fn(),
}: { muted?: boolean; pushToTalk?: boolean; togglePanel?: jest.Mock } = {}) => {
	const AppRoot = mockAppRoot().build();
	localStorage.setItem(callPreferencesStorageKey(undefined), JSON.stringify({ pushToTalk }));

	const wrapper = ({ children }: { children: ReactNode }) => (
		<AppRoot>
			<CallStateProvider value={buildState(muted)}>
				<CallActionsProvider value={actions}>{children}</CallActionsProvider>
			</CallStateProvider>
		</AppRoot>
	);

	const view = renderHook(
		() => {
			// First, as in the window, where the panel toggles are mounted above the call's controls.
			usePanelShortcuts(togglePanel);
			useCallShortcuts();
		},
		{ wrapper },
	);
	await act(async () => undefined);
	return view;
};

const press = (init: KeyboardEventInit, target: Element | Window = window) => {
	const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
	fireEvent(target, event);
	return event;
};

const letGo = (init: KeyboardEventInit) => fireEvent(window, new KeyboardEvent('keyup', { bubbles: true, ...init }));

const mod = (init: KeyboardEventInit): KeyboardEventInit => ({ ctrlKey: true, ...init });
const ctrlAlt = (init: KeyboardEventInit): KeyboardEventInit => ({ ctrlKey: true, altKey: true, ...init });

let leaveScope: () => void;

beforeEach(() => {
	jest.clearAllMocks();
	localStorage.clear();
	leaveScope = shortcutRegistry.pushScope('conference');
});

afterEach(() => {
	leaveScope();
});

describe('useCallShortcuts', () => {
	it('mutes or unmutes with Ctrl+D, and keeps the browser from bookmarking the page', async () => {
		await setup();

		const event = press(mod({ key: 'd', code: 'KeyD' }));

		expect(actions.toggleMic).toHaveBeenCalledTimes(1);
		expect(event.defaultPrevented).toBe(true);
	});

	it('turns the camera on or off with Ctrl+E', async () => {
		await setup();

		press(mod({ key: 'e', code: 'KeyE' }));

		expect(actions.toggleCamera).toHaveBeenCalledTimes(1);
	});

	it('raises or lowers the hand with Ctrl+Alt+H where the layout reports a symbol for the press', async () => {
		await setup();

		press(ctrlAlt({ key: '˙', code: 'KeyH' }));

		expect(actions.toggleHand).toHaveBeenCalledTimes(1);
	});

	it('acts once for a key that is held down', async () => {
		await setup();

		press(mod({ key: 'd', code: 'KeyD' }));
		press(mod({ key: 'd', code: 'KeyD', repeat: true }));

		expect(actions.toggleMic).toHaveBeenCalledTimes(1);
	});

	it('reaches the hand by its letter on a layout that puts H elsewhere', async () => {
		await setup();

		press(ctrlAlt({ key: 'h', code: 'KeyJ' }));
		press(ctrlAlt({ key: 'd', code: 'KeyH' }));

		expect(actions.toggleHand).toHaveBeenCalledTimes(1);
	});

	// What AltGr types on a Polish keyboard, where Windows reports AltGr as Ctrl + Alt.
	it('reaches the hand by its key when the press reports an accented letter', async () => {
		await setup();

		press(ctrlAlt({ key: 'ħ', code: 'KeyH' }));

		expect(actions.toggleHand).toHaveBeenCalledTimes(1);
	});

	// A Turkish F keyboard has H where QWERTY has P.
	it("reaches the hand by its letter on a key that is another shortcut's on QWERTY", async () => {
		const togglePanel = jest.fn();
		await setup({ togglePanel });

		press(ctrlAlt({ key: 'h', code: 'KeyP' }));

		expect(actions.toggleHand).toHaveBeenCalledTimes(1);
		expect(togglePanel).not.toHaveBeenCalled();
	});

	it('acts once where the letter and its usual key agree', async () => {
		await setup();

		press(ctrlAlt({ key: 'h', code: 'KeyH' }));

		expect(actions.toggleHand).toHaveBeenCalledTimes(1);
	});

	it('leaves the keys alone while typing', async () => {
		await setup();
		const input = document.body.appendChild(document.createElement('textarea'));

		const event = press(mod({ key: 'd', code: 'KeyD' }), input);
		press(ctrlAlt({ key: 'h', code: 'KeyH' }), input);
		input.remove();

		expect(actions.toggleMic).not.toHaveBeenCalled();
		expect(actions.toggleHand).not.toHaveBeenCalled();
		expect(event.defaultPrevented).toBe(false);
	});

	it('does nothing outside the conference window', async () => {
		leaveScope();
		await setup();

		press(mod({ key: 'd', code: 'KeyD' }));

		expect(actions.toggleMic).not.toHaveBeenCalled();
	});

	describe('push to talk', () => {
		const space: KeyboardEventInit = { key: ' ', code: 'Space' };

		it('ignores Space until it is turned on', async () => {
			await setup({ pushToTalk: false });

			const event = press(space);

			expect(actions.pushToTalk).not.toHaveBeenCalled();
			expect(event.defaultPrevented).toBe(false);
		});

		it('opens a muted microphone while Space is held and closes it on release', async () => {
			await setup({ pushToTalk: true });

			press(space);
			press({ ...space, repeat: true });
			expect(actions.pushToTalk.mock.calls).toEqual([[true]]);

			letGo(space);
			expect(actions.pushToTalk.mock.calls).toEqual([[true], [false]]);
			expect(actions.toggleMic).not.toHaveBeenCalled();
		});

		it('closes the microphone on release with another key held by then', async () => {
			await setup({ pushToTalk: true });

			press(space);
			letGo({ ...space, shiftKey: true });

			expect(actions.pushToTalk.mock.calls).toEqual([[true], [false]]);
		});

		it('closes the microphone on release over a field the focus moved to', async () => {
			await setup({ pushToTalk: true });
			const input = document.body.appendChild(document.createElement('input'));

			press(space);
			fireEvent(input, new KeyboardEvent('keyup', { bubbles: true, ...space }));
			input.remove();

			expect(actions.pushToTalk.mock.calls).toEqual([[true], [false]]);
		});

		it('closes the microphone when the window loses the focus with Space still held', async () => {
			await setup({ pushToTalk: true });

			press(space);
			fireEvent.blur(window);

			expect(actions.pushToTalk.mock.calls).toEqual([[true], [false]]);
		});

		it('closes the microphone when the call goes away with Space still held', async () => {
			const view = await setup({ pushToTalk: true });

			press(space);
			view.unmount();

			expect(actions.pushToTalk.mock.calls).toEqual([[true], [false]]);
		});

		it('leaves an open microphone open', async () => {
			await setup({ pushToTalk: true, muted: false });

			press(space);
			letGo(space);

			expect(actions.pushToTalk).not.toHaveBeenCalled();
		});

		it('leaves Space to the button or field that has the focus', async () => {
			await setup({ pushToTalk: true });
			const button = document.body.appendChild(document.createElement('button'));
			const input = document.body.appendChild(document.createElement('input'));

			const onButton = press(space, button);
			press(space, input);
			button.remove();
			input.remove();

			expect(actions.pushToTalk).not.toHaveBeenCalled();
			expect(onButton.defaultPrevented).toBe(false);
		});
	});
});
