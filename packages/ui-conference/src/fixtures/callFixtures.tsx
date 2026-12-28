import type { DeviceSelection } from '@rocket.chat/ui-media';
import { DeviceSelectionProvider } from '@rocket.chat/ui-media';
import type { Decorator } from '@storybook/react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { action } from 'storybook/actions';

import CallPinScope from '../call/CallPinScope.js';
import type { CallActions, CallDiagnosticsData, CallSelf, CallState, RemoteParticipantInfo, ScreenInk } from '../call/context.js';
import { CallActionsProvider, CallDiagnosticsProvider, CallStateProvider, ScreenInkProvider } from '../call/context.js';
import type { InkShape } from '../call/lib/ink.js';
import { putInkShape } from '../call/lib/ink.js';
import type { NoiseSuppressionSelection } from '../devices/NoiseSuppressionContext.js';
import { NoiseSuppressionProvider } from '../devices/NoiseSuppressionContext.js';
import type { VideoQualitySelection } from '../devices/VideoQualityContext.js';
import { VideoQualityProvider } from '../devices/VideoQualityContext.js';
import type { BackgroundEffectFixture } from './backgroundFixtures.js';
import { FakeBackgroundEffectProvider } from './backgroundFixtures.js';
import { JOHN_DOE_ID } from './storyFixtures.js';

/** An initials avatar in a colour of its own per name, so the tiles on a stage are told apart and keep their look. */
export const initialsAvatar = (displayName: string): string => {
	const hue = [...displayName].reduce((hash, character) => (hash * 31 + character.charCodeAt(0)) % 360, 0);
	const initials = displayName
		.split(' ')
		.map((word) => [...word][0])
		.slice(0, 2)
		.join('')
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;');
	const markup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="hsl(${hue} 65% 52%)"/><text x="32" y="41" font-family="sans-serif" font-size="24" font-weight="600" fill="white" text-anchor="middle">${initials}</text></svg>`;
	return `data:image/svg+xml;utf8,${encodeURIComponent(markup)}`;
};

export const buildCallSelf = (overrides: Partial<CallSelf> = {}): CallSelf => ({
	id: JOHN_DOE_ID,
	displayName: 'John Doe',
	avatarUrl: initialsAvatar(overrides.displayName ?? 'John Doe'),
	muted: false,
	cameraOn: false,
	screenSharing: false,
	handRaised: false,
	speakingWhileMuted: false,
	...overrides,
});

export const buildRemoteParticipant = (
	overrides: Partial<RemoteParticipantInfo> & Pick<RemoteParticipantInfo, 'id' | 'displayName'>,
): RemoteParticipantInfo => ({ muted: false, held: false, avatarUrl: initialsAvatar(overrides.displayName), ...overrides });

/** The same five people every call story is about, so a layout story differs from the next only in its layout. */
export const remoteParticipants: RemoteParticipantInfo[] = [
	buildRemoteParticipant({ id: 'ada', displayName: 'Ada Lovelace' }),
	buildRemoteParticipant({ id: 'grace', displayName: 'Grace Hopper', muted: true }),
	buildRemoteParticipant({ id: 'alan', displayName: 'Alan Turing' }),
	buildRemoteParticipant({ id: 'katherine', displayName: 'Katherine Johnson', held: true }),
];

/** A drawn frame standing in for a shared screen, since a story has no screen to capture. */
export const buildScreenStream = (): MediaStream => {
	const canvas = document.createElement('canvas');
	canvas.width = 1280;
	canvas.height = 720;
	// Neither exists outside a browser, where the story is only checked for what surrounds the picture.
	if (typeof canvas.captureStream !== 'function') {
		return {} as MediaStream;
	}
	const context = canvas.getContext('2d');
	if (context) {
		context.fillStyle = '#1f2329';
		context.fillRect(0, 0, canvas.width, canvas.height);
		context.fillStyle = '#e4e7ea';
		context.fillRect(80, 80, canvas.width - 160, 64);
		context.fillRect(80, 184, 720, 456);
		context.fillRect(840, 184, 360, 456);
	}
	return canvas.captureStream();
};

export const buildCallState = ({
	self,
	...overrides
}: Omit<Partial<CallState>, 'self'> & { self?: Partial<CallSelf> } = {}): CallState => ({
	self: buildCallSelf(self),
	remoteParticipants: [],
	raisedHands: [],
	activeReactions: [],
	startedAt: new Date(),
	connectionState: 'connected',
	...overrides,
});

export const buildCallActions = (): CallActions => ({
	toggleMic: action('toggleMic'),
	pushToTalk: action('pushToTalk'),
	toggleCamera: action('toggleCamera'),
	toggleScreenShare: action('toggleScreenShare'),
	toggleScreenAudio: action('toggleScreenAudio'),
	toggleHand: action('toggleHand'),
	sendReaction: action('sendReaction'),
	muteParticipant: action('muteParticipant'),
	leave: action('leave'),
});

/** What the browser would list, since a story has no hardware of its own. */
export const fakeDevices = [
	{ deviceId: 'default', kind: 'audioinput', label: 'Default - MacBook Pro Microphone', groupId: 'built-in' },
	{ deviceId: 'built-in-mic', kind: 'audioinput', label: 'MacBook Pro Microphone', groupId: 'built-in' },
	{ deviceId: 'yeti', kind: 'audioinput', label: 'Yeti Stereo Microphone (046d:0ab7)', groupId: 'usb' },
	{ deviceId: 'default', kind: 'audiooutput', label: 'Default - MacBook Pro Speakers', groupId: 'built-in' },
	{ deviceId: 'facetime', kind: 'videoinput', label: 'FaceTime HD Camera', groupId: 'built-in' },
	{ deviceId: 'brio', kind: 'videoinput', label: 'Logitech BRIO (046d:085e)', groupId: 'brio' },
] as unknown as MediaDeviceInfo[];

export const buildDeviceSelection = (overrides: Partial<DeviceSelection> = {}): DeviceSelection => ({
	devices: fakeDevices,
	selectedIds: { audioinput: 'default', audiooutput: 'default', videoinput: 'facetime' },
	select: action('select'),
	...overrides,
});

export const buildVideoQuality = (overrides: Partial<VideoQualitySelection> = {}): VideoQualitySelection => ({
	quality: 'auto',
	qualities: ['auto', 'h1080', 'h720', 'h360', 'h180'],
	height: 720,
	pending: false,
	select: action('selectVideoQuality'),
	...overrides,
});

export const buildNoiseSuppression = (overrides: Partial<NoiseSuppressionSelection> = {}): NoiseSuppressionSelection => ({
	method: 'browser',
	methods: ['none', 'browser', 'rnnoise'],
	pending: false,
	select: action('selectNoiseMethod'),
	...overrides,
});

export const diagnosticsSample: CallDiagnosticsData = {
	serverUrl: 'wss://livekit.example.com',
	connectionState: 'connected',
	connectionQuality: 'excellent',
	roundTripTimeMs: 42,
	uploadKbps: 1480,
	downloadKbps: 3210,
	totalBytesSent: 18_400_000,
	totalBytesReceived: 41_900_000,
	sendWidth: 1280,
	sendHeight: 720,
	sendFps: 30,
	sendCodec: 'VP8',
	participants: [
		{
			id: 'ada',
			displayName: 'Ada Lovelace',
			videoWidth: 1280,
			videoHeight: 720,
			videoCodec: 'VP8',
			fps: 30,
			videoBitrateKbps: 1210,
			audioBitrateKbps: 32,
			packetsLost: 3,
			jitterMs: 4,
		},
	],
	timestamp: 0,
};

/** Ink that stays in the story: what the reader draws on their own screen is kept, and sent nowhere. */
const useStoryScreenInk = (selfId: string, drawn: ScreenInk['shapes'] = {}): ScreenInk => {
	const [shapes, setShapes] = useState(drawn);
	const change = (own: (shapes: InkShape[]) => InkShape[]) => setShapes((all) => ({ ...all, [selfId]: own(all[selfId] ?? []) }));

	return {
		shapes,
		draw: (shape) => change((own) => putInkShape(own, shape)),
		erase: (shapeId) => change((own) => own.filter(({ id }) => id !== shapeId)),
		clear: () => change(() => []),
	};
};

export type CallFixture = {
	state?: Parameters<typeof buildCallState>[0];
	screenInk?: ScreenInk['shapes'];
	deviceSelection?: Partial<DeviceSelection>;
	videoQuality?: Partial<VideoQualitySelection>;
	noiseSuppression?: Partial<NoiseSuppressionSelection>;
	backgroundEffect?: BackgroundEffectFixture;
	diagnostics?: CallDiagnosticsData | null;
};

const CallContexts = ({
	state,
	deviceSelection,
	videoQuality,
	noiseSuppression,
	backgroundEffect,
	diagnostics = null,
	screenInk,
	children,
}: CallFixture & { children: ReactNode }) => {
	// Built on mount, so the call starts when the story does and the timer in a snapshot always reads zero.
	const [callState] = useState(() => buildCallState(state));
	const [actions] = useState(buildCallActions);
	const [devices] = useState(() => buildDeviceSelection(deviceSelection));
	const [quality] = useState(() => buildVideoQuality(videoQuality));
	const [noise] = useState(() => buildNoiseSuppression(noiseSuppression));
	const ink = useStoryScreenInk(callState.self.id, screenInk);

	return (
		<CallStateProvider value={callState}>
			<CallActionsProvider value={actions}>
				<DeviceSelectionProvider value={devices}>
					<VideoQualityProvider value={quality}>
						<NoiseSuppressionProvider value={noise}>
							<FakeBackgroundEffectProvider {...backgroundEffect}>
								<CallDiagnosticsProvider value={diagnostics}>
									<ScreenInkProvider value={ink}>
										<CallPinScope>{children}</CallPinScope>
									</ScreenInkProvider>
								</CallDiagnosticsProvider>
							</FakeBackgroundEffectProvider>
						</NoiseSuppressionProvider>
					</VideoQualityProvider>
				</DeviceSelectionProvider>
			</CallActionsProvider>
		</CallStateProvider>
	);
};

/** The contexts a provider running the call in this window fills, told rather than connected: every action logs. */
export const withCall =
	(fixture: CallFixture = {}): Decorator =>
	// oxlint-disable-next-line react/display-name
	(Story) => (
		<CallContexts
			state={fixture.state}
			deviceSelection={fixture.deviceSelection}
			videoQuality={fixture.videoQuality}
			noiseSuppression={fixture.noiseSuppression}
			backgroundEffect={fixture.backgroundEffect}
			diagnostics={fixture.diagnostics}
			screenInk={fixture.screenInk}
		>
			<Story />
		</CallContexts>
	);
