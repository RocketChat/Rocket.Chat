import { useLiveKitRoom } from '@livekit/components-react';
import type { CallActions, CallState } from '@rocket.chat/ui-conference/window';
import { act, render } from '@testing-library/react';
import { ConnectionState, DisconnectReason } from 'livekit-client';
import type { ReactNode } from 'react';

import { failureForConnectError, failureForDisconnect } from './callFailure.js';
import { LiveKitCallProvider } from './LiveKitCallProvider.js';

const room = { state: ConnectionState.Disconnected, on: jest.fn(), off: jest.fn() };
const screenAudioTrack = { isMuted: false, mute: jest.fn(), unmute: jest.fn() };
/** The reader's share as LiveKit has it; `audio` only when the picker let the screen's audio through. */
let sharing: { audio: boolean } | undefined;
const publications: Record<string, unknown> = {
	screen_share: { track: { mediaStream: { id: 'screen' } } },
	screen_share_audio: { audioTrack: screenAudioTrack },
};
const localParticipant = {
	identity: 'me',
	getTrackPublication: (source: string) =>
		sharing && (source !== 'screen_share_audio' || sharing.audio) ? publications[source] : undefined,
	setMicrophoneEnabled: jest.fn(),
	setCameraEnabled: jest.fn(),
	setScreenShareEnabled: jest.fn(),
	createScreenTracks: jest.fn(),
};
const dispatchToastMessage = jest.fn();
let actions: CallActions | undefined;
let state: CallState | undefined;

jest.mock('livekit-client', () => ({
	...jest.requireActual('livekit-client'),
	Room: jest.fn(() => room),
}));

jest.mock('@livekit/components-react', () => ({
	useLiveKitRoom: jest.fn(),
	useConnectionState: () => 'connected',
	useLocalParticipant: () => ({
		localParticipant,
		isMicrophoneEnabled: true,
		isCameraEnabled: false,
		isScreenShareEnabled: Boolean(sharing),
	}),
	useParticipants: () => [],
	useTracks: ([source]: string[]) =>
		source === 'screen_share_audio' && sharing?.audio
			? [{ participant: localParticipant, publication: { isMuted: screenAudioTrack.isMuted } }]
			: [],
	RoomAudioRenderer: () => null,
}));

jest.mock('@rocket.chat/ui-contexts', () => ({
	useToastMessageDispatch: () => dispatchToastMessage,
	useUser: () => null,
	useUserAvatarPath: () => () => '',
}));

jest.mock('@rocket.chat/ui-client', () => ({
	useUserDisplayName: () => '',
}));

jest.mock('@rocket.chat/ui-conference/window', () => ({
	CallStateProvider: ({ value, children }: { value: CallState; children: ReactNode }) => {
		state = value;
		return children;
	},
	CallActionsProvider: ({ value, children }: { value: CallActions; children: ReactNode }) => {
		actions = value;
		return children;
	},
	VideoQualityProvider: ({ children }: { children: ReactNode }) => children,
	NoiseSuppressionProvider: ({ children }: { children: ReactNode }) => children,
	CallDiagnosticsProvider: ({ children }: { children: ReactNode }) => children,
	playJoinChime: jest.fn(),
	playMutedReminder: jest.fn(),
	useUpdateCallPreferences: () => jest.fn(),
}));

jest.mock('@rocket.chat/ui-media', () => ({
	DeviceSelectionProvider: ({ children }: { children: ReactNode }) => children,
}));

// Which failure each event means is `callFailure`'s to say; this is about what the provider does with the answer.
jest.mock('./callFailure', () => ({
	failureForCredentialsError: jest.fn(() => 'no-credentials'),
	failureForConnectError: jest.fn(() => 'could-not-connect'),
	failureForDisconnect: jest.fn(() => 'disconnected'),
}));

jest.mock('./useCallDataChannel', () => ({
	useCallDataChannel: () => ({ raisedHands: [], localHandRaised: false, activeReactions: [] }),
}));
jest.mock('./useCallDiagnostics', () => ({ useCallDiagnostics: () => null }));
jest.mock('./useSendResolution', () => ({ useSendResolution: () => undefined }));
jest.mock('./useSpeakingWhileMuted', () => ({ useSpeakingWhileMuted: () => false }));
jest.mock('./useVideoQuality', () => ({ useVideoQuality: () => ({}) }));
jest.mock('./useNoiseSuppression', () => ({ useNoiseSuppression: () => ({}) }));

jest.mock('./useLiveKitTransport', () => ({
	useLiveKitTransport: () => ({ data: { serverUrl: 'wss://lk', token: 'token' }, error: null }),
}));

jest.mock('./useCallDeviceSwitching', () => ({
	useCallDeviceSwitching: () => ({ devices: [], selectedIds: {}, select: jest.fn() }),
}));

const mockedUseLiveKitRoom = jest.mocked(useLiveKitRoom);

const renderProvider = () => {
	const onCallConnected = jest.fn();
	const onLeft = jest.fn();
	const onFailed = jest.fn();
	render(
		<LiveKitCallProvider
			callId='call1'
			connect
			onConnected={onCallConnected}
			onLeft={onLeft}
			onFailed={onFailed}
			rnnoiseBaseUrl='/video-conference/assets/rnnoise'
		>
			<div />
		</LiveKitCallProvider>,
	);
	const { onError, onConnected, onDisconnected } = mockedUseLiveKitRoom.mock.calls[mockedUseLiveKitRoom.mock.calls.length - 1][0];
	return {
		onCallConnected,
		onLeft,
		onFailed,
		onError: onError as (error: Error) => void,
		onConnected: onConnected as () => void,
		onDisconnected: onDisconnected as (reason?: DisconnectReason) => void,
	};
};

beforeEach(() => {
	jest.clearAllMocks();
	room.state = ConnectionState.Disconnected;
	sharing = undefined;
	screenAudioTrack.isMuted = false;
});

it('says when it is connected to the call', () => {
	const { onCallConnected, onConnected } = renderProvider();

	expect(onCallConnected).not.toHaveBeenCalled();

	act(() => onConnected());

	expect(onCallConnected).toHaveBeenCalledTimes(1);
});

it('reports a call it could not connect to, without leaving it', () => {
	const { onLeft, onFailed, onError } = renderProvider();

	act(() => onError(new Error('could not establish signal connection')));

	expect(onFailed).toHaveBeenCalledWith('could-not-connect');
	expect(onLeft).not.toHaveBeenCalled();
});

it('reports nothing for a connection error that is no failure', () => {
	jest.mocked(failureForConnectError).mockReturnValueOnce(undefined);
	const { onFailed, onError } = renderProvider();

	act(() => onError(new Error('Connection attempt aborted')));

	expect(onFailed).not.toHaveBeenCalled();
});

// A microphone refusing to publish is worth saying, not worth hanging up over.
it('keeps a call it is in when something inside it fails', () => {
	room.state = ConnectionState.Connected;
	const { onLeft, onFailed, onError } = renderProvider();

	act(() => onError(new Error('could not publish microphone')));

	expect(dispatchToastMessage).toHaveBeenCalled();
	expect(onFailed).not.toHaveBeenCalled();
	expect(onLeft).not.toHaveBeenCalled();
});

it('reports a call that went from under the reader, having been in it', () => {
	const { onLeft, onFailed, onConnected, onDisconnected } = renderProvider();

	act(() => onConnected());
	act(() => onDisconnected(DisconnectReason.DUPLICATE_IDENTITY));

	expect(failureForDisconnect).toHaveBeenCalledWith(DisconnectReason.DUPLICATE_IDENTITY, true);
	expect(onFailed).toHaveBeenCalledWith('disconnected');
	expect(onLeft).not.toHaveBeenCalled();
});

// Leaving the page disconnects the room, and that must not be answered by closing the window being navigated.
it('reports nothing for a disconnect that is no failure', () => {
	jest.mocked(failureForDisconnect).mockReturnValueOnce(undefined);
	const { onLeft, onFailed, onDisconnected } = renderProvider();

	act(() => onDisconnected(DisconnectReason.CLIENT_INITIATED));

	expect(onFailed).not.toHaveBeenCalled();
	expect(onLeft).not.toHaveBeenCalled();
});

it('leaves only when the reader asks to', () => {
	const { onLeft, onFailed } = renderProvider();

	act(() => actions?.leave());

	expect(onLeft).toHaveBeenCalled();
	expect(onFailed).not.toHaveBeenCalled();
});

it('says nothing when the reader cancels the screen picker, but reports a real failure', async () => {
	renderProvider();

	localParticipant.createScreenTracks.mockRejectedValueOnce(Object.assign(new Error('cancelled'), { name: 'NotAllowedError' }));
	await act(async () => actions?.toggleScreenShare());
	expect(dispatchToastMessage).not.toHaveBeenCalled();

	localParticipant.createScreenTracks.mockRejectedValueOnce(new Error('not supported'));
	await act(async () => actions?.toggleScreenShare());
	expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: expect.any(Error) });
});

it('stops the share the reader is in', async () => {
	sharing = { audio: true };
	renderProvider();

	localParticipant.setScreenShareEnabled.mockResolvedValueOnce(undefined);
	await act(async () => actions?.toggleScreenShare());

	expect(localParticipant.setScreenShareEnabled).toHaveBeenCalledWith(false);
	expect(localParticipant.createScreenTracks).not.toHaveBeenCalled();
});

// The picker decides whether a share carries audio, and none can be added to it afterwards.
it('has no screen audio to mute when the screen was shared without it', () => {
	sharing = { audio: false };
	renderProvider();

	expect(state?.self.screenSharing).toBe(true);
	expect(state?.self.screenAudioMuted).toBeUndefined();
});

it('mutes and unmutes the audio of the shared screen', async () => {
	sharing = { audio: true };
	screenAudioTrack.mute.mockResolvedValue(undefined);
	screenAudioTrack.unmute.mockResolvedValue(undefined);
	renderProvider();

	expect(state?.self.screenAudioMuted).toBe(false);
	await act(async () => actions?.toggleScreenAudio());
	expect(screenAudioTrack.mute).toHaveBeenCalledTimes(1);

	screenAudioTrack.isMuted = true;
	renderProvider();

	expect(state?.self.screenAudioMuted).toBe(true);
	await act(async () => actions?.toggleScreenAudio());
	expect(screenAudioTrack.unmute).toHaveBeenCalledTimes(1);
});

describe('push to talk', () => {
	// The permission prompt holds the microphone back for as long as the reader takes to answer it.
	it('closes a microphone that opens after the key was let go', async () => {
		renderProvider();
		let opened: () => void = () => undefined;
		localParticipant.setMicrophoneEnabled.mockReturnValueOnce(
			new Promise<void>((resolve) => {
				opened = resolve;
			}),
		);
		localParticipant.setMicrophoneEnabled.mockResolvedValue(undefined);

		await act(async () => actions?.pushToTalk(true));
		await act(async () => actions?.pushToTalk(false));
		localParticipant.setMicrophoneEnabled.mockClear();
		await act(async () => opened());

		expect(localParticipant.setMicrophoneEnabled.mock.calls).toEqual([[false]]);
	});

	it('leaves a microphone that opens late open while the key is held again', async () => {
		renderProvider();
		let opened: () => void = () => undefined;
		localParticipant.setMicrophoneEnabled.mockReturnValueOnce(
			new Promise<void>((resolve) => {
				opened = resolve;
			}),
		);
		localParticipant.setMicrophoneEnabled.mockResolvedValue(undefined);

		await act(async () => actions?.pushToTalk(true));
		await act(async () => actions?.pushToTalk(false));
		await act(async () => actions?.pushToTalk(true));
		localParticipant.setMicrophoneEnabled.mockClear();
		await act(async () => opened());

		expect(localParticipant.setMicrophoneEnabled).not.toHaveBeenCalled();
	});
});
