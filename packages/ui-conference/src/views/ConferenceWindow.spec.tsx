import { mockAppRoot } from '@rocket.chat/mock-providers';
import { shortcutRegistry } from '@rocket.chat/ui-client';
import type { DeviceSelection } from '@rocket.chat/ui-media';
import { DeviceSelectionProvider } from '@rocket.chat/ui-media';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';

import ConferenceWindow from './ConferenceWindow.js';
import type { CallState } from '../call/context.js';
import { CallActionsProvider, CallDiagnosticsProvider, CallStateProvider } from '../call/context.js';
import type { ConferenceContextValue, ConferencePanel } from '../context/ConferenceContext.js';
import { ConferenceContext } from '../context/ConferenceContext.js';
import type { NoiseSuppressionSelection } from '../devices/NoiseSuppressionContext.js';
import { NoiseSuppressionProvider } from '../devices/NoiseSuppressionContext.js';
import type { VideoQualitySelection } from '../devices/VideoQualityContext.js';
import { VideoQualityProvider } from '../devices/VideoQualityContext.js';
import { buildConferenceContext } from '../fixtures/storyFixtures.js';
import { WindowFailure } from '../lib/windowFailures.js';

const buildCallState = (overrides: Partial<CallState> = {}): CallState => ({
	self: {
		id: 'john.doe',
		displayName: 'John Doe',
		muted: false,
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
	...overrides,
});

const actions = {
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

const deviceSelection: DeviceSelection = {
	devices: [],
	selectedIds: {},
	select: jest.fn(),
};

const videoQuality: VideoQualitySelection = { quality: 'auto', qualities: [], pending: false, select: jest.fn() };

const noiseSuppression: NoiseSuppressionSelection = { method: 'browser', methods: ['none', 'browser'], pending: false, select: jest.fn() };

/** What a provider running the call in this window provides around it. */
const CallContexts = ({ state = buildCallState(), children }: { state?: CallState; children: ReactNode }) => (
	<CallStateProvider value={state}>
		<CallActionsProvider value={actions}>
			<DeviceSelectionProvider value={deviceSelection}>
				<VideoQualityProvider value={videoQuality}>
					<NoiseSuppressionProvider value={noiseSuppression}>
						<CallDiagnosticsProvider value={null}>{children}</CallDiagnosticsProvider>
					</NoiseSuppressionProvider>
				</VideoQualityProvider>
			</DeviceSelectionProvider>
		</CallActionsProvider>
	</CallStateProvider>
);

/**
 * A thread is shown inside the chat panel, so it cannot outlive it. The window is not the only thing that can
 * close that panel — a provider's own chat button reaches `panel.set` straight past the window's own toggle —
 * so the rule has to follow the panel rather than the click that moved it.
 */
const close = jest.fn();

const renderWindow = (activePanel: ConferencePanel | undefined) => {
	const AppRoot = mockAppRoot().withJohnDoe().build();

	const value: ConferenceContextValue = buildConferenceContext({
		// Embedded, so the window renders without an iframe: the frame loading has nothing to do with the rule
		// under test and its `onLoad` only adds an unactioned state update to the output.
		session: { joined: true, embedded: true, loading: false },
		room: { rid: 'room-id', loading: false },
		panel: { active: activePanel, set: jest.fn() },
		thread: { tmid: 'a-thread', open: jest.fn(), close },
	});

	const wrapper = ({ children }: { children: ReactNode }) => (
		<AppRoot>
			<CallContexts>
				<ConferenceContext.Provider value={value}>{children}</ConferenceContext.Provider>
			</CallContexts>
		</AppRoot>
	);

	return render(<ConferenceWindow />, { wrapper });
};

beforeEach(() => {
	close.mockClear();
});

it('keeps the thread while the chat panel it lives in is open', () => {
	renderWindow('chat');

	expect(close).not.toHaveBeenCalled();
});

// The case the provider's own button reaches: the panel moves without the window's toggle being the one to
// move it. Left alone, reopening the chat brought the previous thread back with it.
it('closes the thread when the panel moves off the chat', () => {
	renderWindow('members');

	expect(close).toHaveBeenCalled();
});

it('closes the thread when every panel is shut', () => {
	renderWindow(undefined);

	expect(close).toHaveBeenCalled();
});

describe('a call that runs in this window', () => {
	const renderNative = ({ state, ...overrides }: Partial<ConferenceContextValue> & { state?: CallState } = {}) => {
		const AppRoot = mockAppRoot()
			.withJohnDoe()
			.withTranslations('en', 'core', {
				__name__raised_their_hand: '{{name}} raised their hand',
				Chat_message_from_name: '{{name}}: {{message}}',
			})
			.build();

		const value = buildConferenceContext({
			session: { joined: true, embedded: true, loading: false },
			room: { rid: 'room-id', loading: false },
			...overrides,
		});

		const wrapper = ({ children }: { children: ReactNode }) => (
			<AppRoot>
				<CallContexts state={state}>
					<ConferenceContext.Provider value={value}>{children}</ConferenceContext.Provider>
				</CallContexts>
			</AppRoot>
		);

		return render(<ConferenceWindow />, { wrapper });
	};

	// The call's header and controls belong in this window's bars, not in a strip of the call's own.
	it("puts the call's stage in the window and its controls in the window's bar", () => {
		renderNative();

		expect(screen.getByRole('region', { name: 'Video_Conference' })).toBeInTheDocument();
		expect(screen.getByRole('contentinfo')).toContainElement(screen.getByRole('button', { name: 'Leave_call' }));
	});

	describe('the panel shortcuts', () => {
		let leaveScope: () => void;

		beforeEach(() => {
			leaveScope = shortcutRegistry.pushScope('conference');
		});

		afterEach(() => {
			leaveScope();
		});

		// The key bindings are applied a microtask after they are registered.
		const pressChatShortcut = async () => {
			await act(async () => undefined);
			fireEvent(window, new KeyboardEvent('keydown', { key: 'c', code: 'KeyC', ctrlKey: true, altKey: true, bubbles: true }));
		};

		it('open the chat of a call that has been joined', async () => {
			const set = jest.fn();
			renderNative({ panel: { active: undefined, set } });

			await pressChatShortcut();

			expect(set).toHaveBeenCalledWith('chat');
		});

		// A panel opened from a screen that shows none would be there, unasked for, once the call is joined.
		it('do nothing before the call is joined', async () => {
			const set = jest.fn();
			renderNative({
				session: { joined: false, embedded: true, loading: true, retry: jest.fn(), rejoin: jest.fn() },
				panel: { active: undefined, set },
			});

			await pressChatShortcut();

			expect(set).not.toHaveBeenCalled();
		});
	});

	// A provider at an address of its own draws its call inside the frame, controls and all, and provides no call
	// contexts — so nothing of the call's own may be rendered for it.
	it('renders none of the call for a provider at an address of its own', () => {
		const AppRoot = mockAppRoot().withJohnDoe().build();
		const value = buildConferenceContext({
			session: { url: 'https://provider.example/call', joined: true, embedded: false, loading: false, retry: jest.fn() },
			room: { rid: 'room-id', loading: false },
		});

		render(
			<AppRoot>
				<ConferenceContext.Provider value={value}>
					<ConferenceWindow />
				</ConferenceContext.Provider>
			</AppRoot>,
		);

		expect(screen.queryByRole('button', { name: 'Leave_call' })).not.toBeInTheDocument();
	});

	it('opens the connection panel', () => {
		renderNative({ panel: { active: 'diagnostics', set: jest.fn() } });

		expect(screen.getByRole('heading', { name: 'Connection_info' })).toBeInTheDocument();
	});

	// The call reports a hand by participant id; the window is what knows who that is.
	it('names the raised hands from the membership', () => {
		renderNative({
			call: { ...buildConferenceContext().call, members: [{ _id: 'ada', username: 'ada', name: 'Ada Lovelace' }] },
			state: buildCallState({ raisedHands: [{ id: 'ada', raisedAt: 1 }] }),
		});

		expect(screen.getByRole('button', { name: 'Ada Lovelace raised their hand' })).toBeInTheDocument();
	});

	it('opens the chat at a previewed message', async () => {
		const set = jest.fn();
		const jumpToMessage = jest.fn();

		renderNative({
			room: {
				...buildConferenceContext().room,
				rid: 'room-id',
				onNewMessage: (listener) => {
					listener({ _id: 'message-id', username: 'ada', text: 'Can everyone see my screen?' });
					return () => undefined;
				},
				jumpToMessage,
			},
			panel: { set },
		});

		await userEvent.click(screen.getByRole('button', { name: /Can everyone see my screen\?/ }));

		expect(set).toHaveBeenCalledWith('chat');
		expect(jumpToMessage).toHaveBeenCalledWith('message-id');
		expect(screen.getByRole('button', { name: 'Chat' })).toHaveFocus();
	});

	it('clears the previews when the chat is opened', async () => {
		let sent = false;

		renderNative({
			room: {
				...buildConferenceContext().room,
				rid: 'room-id',
				onNewMessage: (listener) => {
					if (!sent) {
						sent = true;
						listener({ _id: 'message-id', username: 'ada', text: 'Can everyone see my screen?' });
					}
					return () => undefined;
				},
			},
		});

		expect(screen.getByRole('button', { name: /Can everyone see my screen\?/ })).toBeInTheDocument();

		// Closed again, so the preview would be back had opening the chat not cleared it.
		await userEvent.click(screen.getByRole('button', { name: 'Chat' }));
		await userEvent.click(screen.getByRole('button', { name: 'Chat' }));

		expect(screen.queryByRole('button', { name: /Can everyone see my screen\?/ })).not.toBeInTheDocument();
	});
});

// Starting a call joins on the start screen, so this window opens joined while the call it belongs to is still being
// read — and an embedded provider is only known from that read. Until then it is loading, not a failed join.
it('waits for the call rather than reporting a join with no URL', () => {
	const AppRoot = mockAppRoot().withJohnDoe().build();
	const value = buildConferenceContext({
		session: { joined: true, embedded: false, loading: false },
		room: { rid: 'room-id', loading: true },
		slots: { loading: <div role='progressbar' /> },
	});

	render(
		<AppRoot>
			<ConferenceContext.Provider value={value}>
				<ConferenceWindow />
			</ConferenceContext.Provider>
		</AppRoot>,
	);

	expect(screen.getByRole('progressbar')).toBeInTheDocument();
	expect(screen.queryByText('error-videoconf-unexpected')).not.toBeInTheDocument();
});

// A call that stopped on its own leaves the window open: closing it is the reader's to do.
it('says why the call stopped instead of showing the preflight again', () => {
	const AppRoot = mockAppRoot().withJohnDoe().build();
	const value = buildConferenceContext({
		session: { joined: false, embedded: false, loading: false, dropped: WindowFailure.ConnectionLost },
		room: { rid: 'room-id', loading: false },
	});

	render(
		<AppRoot>
			<ConferenceContext.Provider value={value}>
				<ConferenceWindow />
			</ConferenceContext.Provider>
		</AppRoot>,
	);

	expect(screen.getByRole('heading', { name: 'Call_connection_lost' })).toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Rejoin' })).toBeInTheDocument();
});

// "Call not found" with nothing to press left the reader to close the window by hand.
it('says the join was refused and offers the way out', () => {
	const AppRoot = mockAppRoot().withJohnDoe().build();
	const value = buildConferenceContext({
		session: { joined: false, embedded: false, loading: false, error: { kind: 'refused' } },
		room: { rid: 'room-id', loading: false },
	});

	render(
		<AppRoot>
			<ConferenceContext.Provider value={value}>
				<ConferenceWindow />
			</ConferenceContext.Provider>
		</AppRoot>,
	);

	expect(screen.getByRole('heading', { name: 'Call_join_refused' })).toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
});
