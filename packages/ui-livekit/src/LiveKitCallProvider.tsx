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
import type { CallActions, CallSelf, CallState, RemoteParticipantInfo } from '@rocket.chat/ui-conference/window';
import {
	CallActionsProvider,
	CallDiagnosticsProvider,
	CallStateProvider,
	NoiseSuppressionProvider,
	BackgroundEffectProvider,
	VideoQualityProvider,
	playJoinChime,
	playMutedReminder,
	useUpdateCallPreferences,
} from '@rocket.chat/ui-conference/window';
import { useToastMessageDispatch, useUser, useUserAvatarPath } from '@rocket.chat/ui-contexts';
import { DeviceSelectionProvider } from '@rocket.chat/ui-media';
import type { Participant, RemoteParticipant } from 'livekit-client';
import { ConnectionState, Room, RoomEvent, Track } from 'livekit-client';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useBackgroundEffect } from './backgroundEffects/useBackgroundEffect.js';
import type { CallConnection, CallSFU, RemoteSFUConnection } from './callConnections.js';
import { OWN_SFU } from './callConnections.js';
import type { CallPerson } from './callParticipants.js';
import { connectionStateFor, isAgentParticipant, otherPeople, subscribedTracksOf, toPersonInfo } from './callParticipants.js';
import type { CallRoster } from './callRoster.js';
import { startScreenShare, stopScreenShare } from './screenShare.js';
import { useArrivalHoldBack } from './useArrivalHoldBack.js';
import { useCallDataChannel } from './useCallDataChannel.js';
import { useCallDeviceSwitching } from './useCallDeviceSwitching.js';
import { useCallDiagnostics } from './useCallDiagnostics.js';
import { useCameraToggle } from './useCameraToggle.js';
import type { FederatedSignals } from './useFederatedSignals.js';
import { useLiveKitTransport } from './useLiveKitTransport.js';
import { useNoiseSuppression } from './useNoiseSuppression.js';
import { useRemoteSFUParticipants } from './useRemoteSFUParticipants.js';
import { useSendResolution } from './useSendResolution.js';
import { useSpeakingWhileMuted } from './useSpeakingWhileMuted.js';
import { useVideoQuality } from './useVideoQuality.js';

export type LiveKitCallProviderProps = {
	callId: string;
	/** Whether to be in the call. The provider is mounted before the join, so this flips while its tree stays put. */
	connect: boolean;
	/** How the preflight left the devices, read as the call connects. */
	preferences?: { mic?: boolean; cam?: boolean; micId?: string; camId?: string; speakerId?: string };
	/** The call ended for this user, whoever ended it. */
	onEnded: () => void;
	/** Where the workspace serves RNNoise's worklet and WebAssembly from. */
	rnnoiseBaseUrl: string;
	/** Who is who in a federated call, whose participants go by their membership's LiveKit identity rather than their user id. */
	roster?: CallRoster;
	/** The other homeservers' SFUs a federated call watches, where the members they host publish. */
	remoteSFUs?: readonly RemoteSFUConnection[];
	/** How hands and reactions cross homeservers in a federated call. */
	federatedSignals?: FederatedSignals;
	children: ReactNode;
};

const NO_REMOTE_SFUS: readonly RemoteSFUConnection[] = [];

/** Names the reader in the call: their user id, or their identity on the SFU until the user is known. */
const selfIdOf = (user: ReturnType<typeof useUser>, localParticipant: Pick<Participant, 'identity'>) =>
	user?._id || localParticipant.identity;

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
 * A LiveKit call running in the conference window, published on this server's SFU. In a federated call, whoever the
 * other homeservers' SFUs carry is in it too. Meant to be loaded lazily, so the SDK is fetched for a call rather than
 * on every page load.
 *
 * Mounted around the window before the join: the room exists from the first render and `connect` is what flips,
 * so nothing it wraps remounts when the call starts.
 */
export const LiveKitCallProvider = ({
	callId,
	connect,
	preferences,
	onEnded,
	rnnoiseBaseUrl,
	roster,
	remoteSFUs = NO_REMOTE_SFUS,
	federatedSignals,
	children,
}: LiveKitCallProviderProps) => {
	const dispatchToastMessage = useToastMessageDispatch();
	const { data: credentials, error: transportError } = useLiveKitTransport(callId, connect);
	const [room] = useState(() => new Room());
	const federated = Boolean(credentials?.federation);

	// Failing before the call is up leaves no call to sit in; failing inside one, as a device refusing to publish
	// does, leaves the call as it was.
	const onCallError = useStableCallback((error: Error) => {
		dispatchToastMessage({ type: 'error', message: error });
		if (room.state === ConnectionState.Disconnected) {
			onEnded();
		}
	});

	useEffect(() => {
		if (transportError) {
			onCallError(transportError);
		}
	}, [transportError, onCallError]);

	// A picker or permission prompt the reader dismissed is them changing their mind, not something to report.
	const onToggleError = useStableCallback((error: unknown) => {
		if (error instanceof Error && error.name === 'NotAllowedError') {
			return;
		}
		dispatchToastMessage({ type: 'error', message: error });
	});

	const arrival = useArrivalPreferences(preferences, connect);
	const [startedAt, setStartedAt] = useState(() => new Date());
	const onConnected = useCallback(() => setStartedAt(new Date()), []);

	const {
		localParticipant,
		isMicrophoneEnabled: micEnabled,
		isCameraEnabled: camEnabled,
		isScreenShareEnabled: screenEnabled,
	} = useLocalParticipant({ room });

	const localCameraPub = localParticipant.getTrackPublication(Track.Source.Camera);
	const localCameraTrack = localCameraPub?.videoTrack;

	// A stalled effect turns the camera off rather than risk sending the room.
	const turnCameraOff = useStableCallback(async () => {
		await localParticipant.setCameraEnabled(false);
	});
	const background = useBackgroundEffect({
		track: camEnabled ? localCameraTrack : undefined,
		onStalled: turnCameraOff,
	});

	const arrivalHoldBack = useArrivalHoldBack(connect, Boolean(arrival?.cam), background.cameraNeedsEffect);

	useLiveKitRoom({
		room,
		token: credentials?.token,
		serverUrl: credentials?.serverUrl,
		connect: connect && Boolean(credentials),
		// Whether to arrive with each track published; which device each opens is `arrival`, below.
		audio: arrival?.mic ?? true,
		video: arrivalHoldBack.video,
		onConnected,
		onDisconnected: onEnded,
		onError: onCallError,
	});

	const roomState = useConnectionState(room);
	const connected = roomState === ConnectionState.Connected;
	const connectionState = connectionStateFor(roomState);

	const persistDevicePreference = useUpdateCallPreferences();
	const allParticipants = useParticipants({ room });

	const remotes = useMemo(() => otherPeople(allParticipants, localParticipant.identity), [allParticipants, localParticipant.identity]);
	const remoteCameraTracks = useTracks([Track.Source.Camera], { room, onlySubscribed: true });
	const remoteScreenTracks = useTracks([Track.Source.ScreenShare], { room, onlySubscribed: true });
	const remoteAudioTracks = useTracks([Track.Source.Microphone], { room, onlySubscribed: true });
	const screenAudioTracks = useTracks([Track.Source.ScreenShareAudio], { room });

	const remoteSFUParticipants = useRemoteSFUParticipants(remoteSFUs);

	const getUserAvatarPath = useUserAvatarPath();

	const personOf = useCallback(
		(sfu: CallSFU, participant: Pick<Participant, 'identity' | 'name'>): CallPerson | undefined => {
			if (federated) {
				return roster?.personOn(sfu, participant.identity);
			}
			// Outside a federated call a participant's identity is their user id, which is what names their avatar.
			return {
				id: participant.identity,
				displayName: participant.name || participant.identity,
				avatarUrl: getUserAvatarPath({ userId: participant.identity }),
			};
		},
		[federated, roster, getUserAvatarPath],
	);

	// Each person with the identity they are seen under, which is the one a request meant for them has to name.
	const { remoteParticipants, identities } = useMemo(() => {
		const ownTracks = { camera: remoteCameraTracks, screen: remoteScreenTracks, microphone: remoteAudioTracks };
		const people: RemoteParticipantInfo[] = [];
		const identityByPerson = new Map<string, string>();

		const add = (sfu: CallSFU, participant: Parameters<typeof toPersonInfo>[0], tracks: Parameters<typeof toPersonInfo>[1]) => {
			const person = personOf(sfu, participant);
			if (person) {
				people.push(toPersonInfo(participant, tracks, person));
				identityByPerson.set(person.id, participant.identity);
			}
		};

		remotes.forEach((participant) => add(OWN_SFU, participant, ownTracks));
		remoteSFUParticipants.forEach(({ connection, participant }) => add(connection.sfu, participant, subscribedTracksOf(participant)));

		return { remoteParticipants: people, identities: identityByPerson };
	}, [remotes, remoteSFUParticipants, remoteCameraTracks, remoteScreenTracks, remoteAudioTracks, personOf]);

	const localScreenPub = localParticipant.getTrackPublication(Track.Source.ScreenShare);
	const localMicPub = localParticipant.getTrackPublication(Track.Source.Microphone);
	// The self-view shows what others receive, effect included.
	const cameraStream = camEnabled ? background.selfViewStream : undefined;
	const screenStream = screenEnabled ? localScreenPub?.track?.mediaStream : undefined;
	const microphoneStream = localMicPub?.track?.mediaStream;
	// Published only when the reader let the browser's picker share audio, so its absence means there is nothing to mute.
	const localScreenAudioPub = screenAudioTracks.find((t) => t.participant.identity === localParticipant.identity)?.publication;
	const screenAudioMuted = screenStream ? localScreenAudioPub?.isMuted : undefined;

	const sendResolution = useSendResolution(localCameraTrack);
	const videoQuality = useVideoQuality(room, camEnabled ? localCameraTrack : undefined, sendResolution?.height);
	const noiseSuppression = useNoiseSuppression(room, localMicPub?.audioTrack, rnnoiseBaseUrl);

	// Everyone whose media arrives, on whichever SFU they publish.
	const diagnostics = useCallDiagnostics(
		room,
		[
			...allParticipants.filter((p) => p !== localParticipant && personOf(OWN_SFU, p)),
			...remoteSFUParticipants
				.filter(({ connection, participant }) => personOf(connection.sfu, participant))
				.map(({ participant }) => participant),
		],
		credentials?.serverUrl ?? '',
		connected,
	);

	const connections = useMemo((): CallConnection[] => [{ sfu: OWN_SFU, room }, ...remoteSFUs], [room, remoteSFUs]);

	useEffect(() => {
		const isPerson = (sfu: CallSFU, participant: RemoteParticipant) =>
			!isAgentParticipant(participant) && Boolean(personOf(sfu, participant));

		const stops = connections.map(({ sfu, room: connectionRoom }) => {
			const onConnect = (participant: RemoteParticipant) => {
				if (!isPerson(sfu, participant)) return;
				// People only, the reader included, so the chime sounds while the call grows to six and is silent from the seventh.
				const people = connections.reduce(
					(count, other) => count + [...other.room.remoteParticipants.values()].filter((p) => isPerson(other.sfu, p)).length,
					1,
				);
				if (people <= JOIN_CHIME_MAX_PARTICIPANTS) {
					playJoinChime();
				}
			};
			connectionRoom.on(RoomEvent.ParticipantConnected, onConnect);
			return () => {
				connectionRoom.off(RoomEvent.ParticipantConnected, onConnect);
			};
		});
		return () => stops.forEach((stop) => stop());
	}, [connections, personOf]);

	const user = useUser();
	const selfId = selfIdOf(user, localParticipant);

	const targetOf = useCallback(
		(personId: string) => (federated ? (identities.get(personId) ?? roster?.identityOf(personId)) : personId),
		[federated, identities, roster],
	);

	const { raisedHands, localHandRaised, activeReactions, toggleHand, sendReaction, muteParticipant } = useCallDataChannel(
		localParticipant,
		{
			selfId,
			connections,
			personOf,
			targetOf,
			federation: federated ? federatedSignals : undefined,
		},
	);

	const deviceSelection = useCallDeviceSwitching(room, arrival);

	const { cameraStarting, toggleCamera } = useCameraToggle({
		room,
		localParticipant,
		cameraTrack: localCameraTrack,
		camEnabled,
		connected,
		deviceId: deviceSelection.selectedIds.videoinput,
		background,
		arrival: arrivalHoldBack,
		onToggled: (cam) => persistDevicePreference({ cam }),
		onError: onToggleError,
	});

	// What the other SFUs carry plays through the speaker the call is on. One switch at a time per room, in the order
	// asked, as on the call's own room: a slow switch finishing last would leave that room on an older speaker.
	const speakerId = deviceSelection.selectedIds.audiooutput;
	const [remoteSpeakerSwitches] = useState(() => new WeakMap<Room, Promise<unknown>>());
	useEffect(() => {
		if (!speakerId) return;
		remoteSFUs.forEach(({ room: remoteRoom }) => {
			const next = (remoteSpeakerSwitches.get(remoteRoom) ?? Promise.resolve())
				.then(() => remoteRoom.switchActiveDevice('audiooutput', speakerId))
				.catch((err: unknown) => console.warn('audiooutput switch failed', err));
			remoteSpeakerSwitches.set(remoteRoom, next);
		});
	}, [remoteSFUs, speakerId, remoteSpeakerSwitches]);

	const speakingWhileMuted = useSpeakingWhileMuted(connected && !micEnabled, playMutedReminder, deviceSelection.selectedIds.audioinput);

	const selfDisplayName = useUserDisplayName({ name: user?.name, username: user?.username });

	const self = useMemo(
		(): CallSelf => ({
			id: selfId,
			displayName: selfDisplayName || '',
			avatarUrl: getUserAvatarPath({ userId: user?._id || '' }),
			muted: !micEnabled,
			cameraOn: Boolean(cameraStream),
			cameraStarting,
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
			selfId,
			user?._id,
			selfDisplayName,
			getUserAvatarPath,
			micEnabled,
			cameraStream,
			cameraStarting,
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
			toggleCamera,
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
			leave: onEnded,
		}),
		[
			persistDevicePreference,
			micEnabled,
			toggleCamera,
			screenEnabled,
			localParticipant,
			toggleHand,
			sendReaction,
			muteParticipant,
			onEnded,
			onToggleError,
		],
	);

	return (
		<CallStateProvider value={state}>
			<CallActionsProvider value={actions}>
				<DeviceSelectionProvider value={deviceSelection}>
					<VideoQualityProvider value={videoQuality}>
						<NoiseSuppressionProvider value={noiseSuppression}>
							<BackgroundEffectProvider value={background.selection}>
								<CallDiagnosticsProvider value={diagnostics ?? null}>
									{children}
									<RoomAudioRenderer room={room} />
									{remoteSFUs.map(({ sfu, room: remoteRoom }) => (
										<RoomAudioRenderer key={sfu.key} room={remoteRoom} />
									))}
								</CallDiagnosticsProvider>
							</BackgroundEffectProvider>
						</NoiseSuppressionProvider>
					</VideoQualityProvider>
				</DeviceSelectionProvider>
			</CallActionsProvider>
		</CallStateProvider>
	);
};

export default LiveKitCallProvider;
