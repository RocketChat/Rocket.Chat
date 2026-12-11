import {
	RoomAudioRenderer,
	useConnectionState,
	useLiveKitRoom,
	useLocalParticipant,
	useParticipants,
	useTracks,
} from '@livekit/components-react';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { useUserDisplayName } from '@rocket.chat/ui-client';
import type { CallActions, CallSelf, CallState, RemoteParticipantInfo, WindowFailure } from '@rocket.chat/ui-conference/window';
import {
	CallActionsProvider,
	CallDiagnosticsProvider,
	CallStateProvider,
	NoiseSuppressionProvider,
	VideoQualityProvider,
	playJoinChime,
	playMutedReminder,
	useUpdateCallPreferences,
} from '@rocket.chat/ui-conference/window';
import { useToastMessageDispatch, useUser, useUserAvatarPath } from '@rocket.chat/ui-contexts';
import { DeviceSelectionProvider } from '@rocket.chat/ui-media';
import type { DisconnectReason, RemoteParticipant } from 'livekit-client';
import { ConnectionState, Room, RoomEvent, Track } from 'livekit-client';
import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { failureForConnectError, failureForCredentialsError, failureForDisconnect } from './callFailure.js';
import { connectionStateFor, isAgentParticipant, otherPeople, toRemoteParticipantInfo } from './callParticipants.js';
import { startScreenShare, stopScreenShare } from './screenShare.js';
import { useCallDataChannel } from './useCallDataChannel.js';
import { useCallDeviceSwitching } from './useCallDeviceSwitching.js';
import { useCallDiagnostics } from './useCallDiagnostics.js';
import { useLiveKitTransport } from './useLiveKitTransport.js';
import { useNoiseSuppression } from './useNoiseSuppression.js';
import { useSendResolution } from './useSendResolution.js';
import { useSpeakingWhileMuted } from './useSpeakingWhileMuted.js';
import { useVideoQuality } from './useVideoQuality.js';

export type LiveKitCallProviderProps = {
	callId: string;
	/** Whether to be in the call. The provider is mounted before the join, so this flips while its tree stays put. */
	connect: boolean;
	/** How the preflight left the devices, read as the call connects. */
	preferences?: { mic?: boolean; cam?: boolean; micId?: string; camId?: string; speakerId?: string };
	/** The reader chose to leave. */
	onLeft: () => void;
	/** The call stopped without the reader asking: it could not be reached, or it went from under them. */
	onFailed: (failure: WindowFailure) => void;
	/** Where the workspace serves RNNoise's worklet and WebAssembly from. */
	rnnoiseBaseUrl: string;
	children: ReactNode;
};

/** New arrivals are announced only while each face in the call still matters. */
const JOIN_CHIME_MAX_PARTICIPANTS = 6;

/** The preflight's choices as they stood when the call connected: what changes during the call is the room's to apply. */
const useArrivalPreferences = (preferences: LiveKitCallProviderProps['preferences'], connect: boolean) => {
	const [arrival, setArrival] = useState(preferences);
	if (!connect && arrival !== preferences) {
		setArrival(preferences);
	}
	return arrival;
};

/**
 * A LiveKit call running in the conference window. Meant to be loaded lazily, so the SDK is fetched for a call
 * rather than on every page load.
 *
 * Mounted around the window before the join: the room exists from the first render and `connect` is what flips,
 * so nothing it wraps remounts when the call starts.
 */
export const LiveKitCallProvider = ({
	callId,
	connect,
	preferences,
	onLeft,
	onFailed,
	rnnoiseBaseUrl,
	children,
}: LiveKitCallProviderProps) => {
	const dispatchToastMessage = useToastMessageDispatch();
	const { data: credentials, error: transportError } = useLiveKitTransport(callId, connect);
	const [room] = useState(() => new Room());

	const fail = useStableCallback(onFailed);

	// Failing before the call is up leaves no call to sit in; failing inside one, as a device refusing to publish
	// does, leaves the call as it was.
	const onCallError = useStableCallback((error: Error) => {
		if (room.state !== ConnectionState.Disconnected) {
			dispatchToastMessage({ type: 'error', message: error });
			return;
		}

		const failure = failureForConnectError(error);
		if (failure) {
			fail(failure);
		}
	});

	useEffect(() => {
		if (transportError) {
			fail(failureForCredentialsError(transportError));
		}
	}, [transportError, fail]);

	// A picker or permission prompt the reader dismissed is them changing their mind, not something to report.
	const onToggleError = useStableCallback((error: unknown) => {
		if (error instanceof Error && error.name === 'NotAllowedError') {
			return;
		}
		dispatchToastMessage({ type: 'error', message: error });
	});

	const arrival = useArrivalPreferences(preferences, connect);
	const [startedAt, setStartedAt] = useState(() => new Date());
	const wasConnected = useRef(false);
	const onConnected = useStableCallback(() => {
		wasConnected.current = true;
		setStartedAt(new Date());
	});

	const onDisconnected = useStableCallback((reason?: DisconnectReason) => {
		const failure = failureForDisconnect(reason, wasConnected.current);
		wasConnected.current = false;
		if (failure) {
			fail(failure);
		}
	});

	useLiveKitRoom({
		room,
		token: credentials?.token,
		serverUrl: credentials?.serverUrl,
		connect: connect && Boolean(credentials),
		// Whether to arrive with each track published; which device each opens is `arrival`, below.
		audio: arrival?.mic ?? true,
		video: arrival?.cam ?? false,
		onConnected,
		onDisconnected,
		onError: onCallError,
	});

	const roomState = useConnectionState(room);
	const connected = roomState === ConnectionState.Connected;
	const connectionState = connectionStateFor(roomState);

	const persistDevicePreference = useUpdateCallPreferences();
	const {
		localParticipant,
		isMicrophoneEnabled: micEnabled,
		isCameraEnabled: camEnabled,
		isScreenShareEnabled: screenEnabled,
	} = useLocalParticipant({ room });
	const allParticipants = useParticipants({ room });

	const remotes = useMemo(() => otherPeople(allParticipants, localParticipant.identity), [allParticipants, localParticipant.identity]);
	const remoteCameraTracks = useTracks([Track.Source.Camera], { room, onlySubscribed: true });
	const remoteScreenTracks = useTracks([Track.Source.ScreenShare], { room, onlySubscribed: true });
	const remoteAudioTracks = useTracks([Track.Source.Microphone], { room, onlySubscribed: true });
	const screenAudioTracks = useTracks([Track.Source.ScreenShareAudio], { room });

	// A participant's identity is their user id, which is what names their avatar.
	const getUserAvatarPath = useUserAvatarPath();

	const remoteParticipants = useMemo(
		(): RemoteParticipantInfo[] =>
			remotes.map((p) =>
				toRemoteParticipantInfo(
					p,
					{ camera: remoteCameraTracks, screen: remoteScreenTracks, microphone: remoteAudioTracks },
					getUserAvatarPath({ userId: p.identity }),
				),
			),
		[remotes, remoteCameraTracks, remoteScreenTracks, remoteAudioTracks, getUserAvatarPath],
	);

	const localCameraPub = localParticipant.getTrackPublication(Track.Source.Camera);
	const localScreenPub = localParticipant.getTrackPublication(Track.Source.ScreenShare);
	const localMicPub = localParticipant.getTrackPublication(Track.Source.Microphone);
	const localCameraTrack = localCameraPub?.videoTrack;

	const cameraStream = camEnabled ? localCameraTrack?.mediaStream : undefined;
	const screenStream = screenEnabled ? localScreenPub?.track?.mediaStream : undefined;
	const microphoneStream = localMicPub?.track?.mediaStream;
	// Published only when the reader let the browser's picker share audio, so its absence means there is nothing to mute.
	const localScreenAudioPub = screenAudioTracks.find((t) => t.participant.identity === localParticipant.identity)?.publication;
	const screenAudioMuted = screenStream ? localScreenAudioPub?.isMuted : undefined;

	const sendResolution = useSendResolution(localCameraTrack);
	const videoQuality = useVideoQuality(room, camEnabled ? localCameraTrack : undefined, sendResolution?.height);
	const noiseSuppression = useNoiseSuppression(room, localMicPub?.audioTrack, rnnoiseBaseUrl);

	const diagnostics = useCallDiagnostics(
		room,
		allParticipants.filter((p) => p !== localParticipant),
		credentials?.serverUrl ?? '',
		connected,
	);

	useEffect(() => {
		const onConnect = (participant: RemoteParticipant) => {
			if (isAgentParticipant(participant)) return;
			// People only, the reader included, so the chime sounds while the call grows to six and is silent from the seventh.
			const people = [...room.remoteParticipants.values()].filter((p) => !isAgentParticipant(p)).length + 1;
			if (people <= JOIN_CHIME_MAX_PARTICIPANTS) {
				playJoinChime();
			}
		};
		room.on(RoomEvent.ParticipantConnected, onConnect);
		return () => {
			room.off(RoomEvent.ParticipantConnected, onConnect);
		};
	}, [room]);

	const { raisedHands, localHandRaised, activeReactions, toggleHand, sendReaction, muteParticipant } = useCallDataChannel(
		room,
		localParticipant,
	);

	const deviceSelection = useCallDeviceSwitching(room, arrival);

	const speakingWhileMuted = useSpeakingWhileMuted(connected && !micEnabled, playMutedReminder, deviceSelection.selectedIds.audioinput);

	const user = useUser();
	const selfDisplayName = useUserDisplayName({ name: user?.name, username: user?.username });

	const self = useMemo(
		(): CallSelf => ({
			id: user?._id || localParticipant.identity,
			displayName: selfDisplayName || '',
			avatarUrl: getUserAvatarPath({ userId: user?._id || '' }),
			muted: !micEnabled,
			cameraOn: Boolean(cameraStream),
			screenSharing: Boolean(screenStream),
			screenAudioMuted,
			handRaised: localHandRaised,
			speakingWhileMuted,
			sendResolution,
			cameraStream,
			screenStream,
			microphoneStream,
		}),
		[
			user?._id,
			localParticipant.identity,
			selfDisplayName,
			getUserAvatarPath,
			micEnabled,
			cameraStream,
			screenStream,
			screenAudioMuted,
			localHandRaised,
			speakingWhileMuted,
			sendResolution,
			microphoneStream,
		],
	);

	const state = useMemo(
		(): CallState => ({ self, remoteParticipants, raisedHands, activeReactions, startedAt, connectionState }),
		[self, remoteParticipants, raisedHands, activeReactions, startedAt, connectionState],
	);

	// Whether push to talk is being held, as last asked: what a microphone that opens late is checked against.
	const talkingRef = useRef(false);

	const actions = useMemo(
		(): CallActions => ({
			// Remembered only once the device switched, so a refused prompt is not stored as the next call's choice.
			toggleMic: () => {
				localParticipant.setMicrophoneEnabled(!micEnabled).then(() => persistDevicePreference({ mic: !micEnabled }), onToggleError);
			},
			pushToTalk: (talking) => {
				talkingRef.current = talking;
				localParticipant
					.setMicrophoneEnabled(talking)
					.then(() => {
						// A microphone that took longer to open than the key was held, as one waiting on a permission prompt does.
						if (talking && !talkingRef.current) {
							return localParticipant.setMicrophoneEnabled(false);
						}
						return undefined;
					})
					.catch(onToggleError);
			},
			toggleCamera: () => {
				localParticipant.setCameraEnabled(!camEnabled).then(() => persistDevicePreference({ cam: !camEnabled }), onToggleError);
			},
			toggleScreenShare: () => {
				(screenEnabled ? stopScreenShare(localParticipant) : startScreenShare(localParticipant)).catch(onToggleError);
			},
			toggleScreenAudio: () => {
				const track = localParticipant.getTrackPublication(Track.Source.ScreenShareAudio)?.audioTrack;
				(track?.isMuted ? track.unmute() : track?.mute())?.catch(onToggleError);
			},
			toggleHand,
			sendReaction,
			muteParticipant,
			leave: onLeft,
		}),
		[
			persistDevicePreference,
			micEnabled,
			camEnabled,
			screenEnabled,
			localParticipant,
			toggleHand,
			sendReaction,
			muteParticipant,
			onLeft,
			onToggleError,
		],
	);

	return (
		<CallStateProvider value={state}>
			<CallActionsProvider value={actions}>
				<DeviceSelectionProvider value={deviceSelection}>
					<VideoQualityProvider value={videoQuality}>
						<NoiseSuppressionProvider value={noiseSuppression}>
							<CallDiagnosticsProvider value={diagnostics ?? null}>
								{children}
								<RoomAudioRenderer room={room} />
							</CallDiagnosticsProvider>
						</NoiseSuppressionProvider>
					</VideoQualityProvider>
				</DeviceSelectionProvider>
			</CallActionsProvider>
		</CallStateProvider>
	);
};

export default LiveKitCallProvider;
