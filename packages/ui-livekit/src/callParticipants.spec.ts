import { ConnectionState, ParticipantKind, Track } from 'livekit-client';

import type { ParticipantTrack } from './callParticipants.js';
import {
	connectionStateFor,
	isAgentParticipant,
	otherPeople,
	subscribedTracksOf,
	toPersonInfo,
	toRemoteParticipantInfo,
} from './callParticipants.js';

const camera = { id: 'camera' } as MediaStream;
const screen = { id: 'screen' } as MediaStream;
const microphone = { id: 'microphone' } as MediaStream;

const person = (identity: string, kind = ParticipantKind.STANDARD) => ({ identity, kind });

const trackFor = (identity: string, mediaStream: MediaStream, isMuted = false): ParticipantTrack => ({
	participant: { identity },
	publication: { isMuted, track: { mediaStream } },
});

const remote = (identity: string, name: string, micMuted?: boolean) => ({
	identity,
	name,
	getTrackPublication: (source: Track.Source) =>
		source === Track.Source.Microphone && micMuted !== undefined ? { isMuted: micMuted } : undefined,
});

describe('isAgentParticipant', () => {
	it('knows an agent by its kind, or by the identity a worker gives one', () => {
		expect(isAgentParticipant(person('ada', ParticipantKind.AGENT))).toBe(true);
		expect(isAgentParticipant(person('agent-AJ_x1'))).toBe(true);
		expect(isAgentParticipant(person('agent_1'))).toBe(true);
		expect(isAgentParticipant(person('AJ_abc123'))).toBe(true);
		expect(isAgentParticipant(person('ada'))).toBe(false);
	});
});

describe('otherPeople', () => {
	it('leaves out the reader and any agent', () => {
		const everyone = [person('me'), person('ada'), person('agent-1'), person('bob')];
		expect(otherPeople(everyone, 'me').map(({ identity }) => identity)).toEqual(['ada', 'bob']);
	});
});

describe('connectionStateFor', () => {
	it('reduces LiveKit states to the four the call UI tells apart', () => {
		expect(connectionStateFor(ConnectionState.Connected)).toBe('connected');
		expect(connectionStateFor(ConnectionState.Connecting)).toBe('connecting');
		expect(connectionStateFor(ConnectionState.Reconnecting)).toBe('reconnecting');
		expect(connectionStateFor(ConnectionState.SignalReconnecting)).toBe('reconnecting');
		expect(connectionStateFor(ConnectionState.Disconnected)).toBe('disconnected');
	});
});

describe('toRemoteParticipantInfo', () => {
	it('picks out their own tracks and names them', () => {
		const info = toRemoteParticipantInfo(
			remote('ada', 'Ada', false),
			{
				camera: [trackFor('bob', screen), trackFor('ada', camera)],
				screen: [trackFor('ada', screen)],
				microphone: [trackFor('ada', microphone)],
			},
			'/avatar/ada',
		);

		expect(info).toEqual({
			id: 'ada',
			displayName: 'Ada',
			avatarUrl: '/avatar/ada',
			muted: false,
			held: false,
			cameraStream: camera,
			screenStream: screen,
			audioStream: microphone,
		});
	});

	// A muted camera still has a stream, and it would draw black where the avatar belongs.
	it('drops the streams of muted publications and counts a missing microphone as muted', () => {
		const info = toRemoteParticipantInfo(
			remote('ada', ''),
			{ camera: [trackFor('ada', camera, true)], screen: [trackFor('ada', screen, true)], microphone: [] },
			'/avatar/ada',
		);

		expect(info).toMatchObject({
			displayName: 'ada',
			muted: true,
			cameraStream: undefined,
			screenStream: undefined,
			audioStream: undefined,
		});
	});
});

describe('toPersonInfo', () => {
	// In a federated call the identity is a hash; the person is who the roster says it is.
	it('draws the participant as the person, with their own tracks', () => {
		const info = toPersonInfo(
			remote('h-ada', 'what the SFU calls her', false),
			{ camera: [trackFor('h-ada', camera)], screen: [], microphone: [trackFor('h-ada', microphone)] },
			{ id: 'ada', displayName: 'Ada', avatarUrl: '/avatar/ada' },
		);

		expect(info).toMatchObject({ id: 'ada', displayName: 'Ada', avatarUrl: '/avatar/ada', muted: false, cameraStream: camera });
	});
});

describe('subscribedTracksOf', () => {
	const publishing = (subscribed: boolean) => ({
		identity: 'h-ada',
		getTrackPublication: (source: Track.Source) =>
			source === Track.Source.Camera ? { isSubscribed: subscribed, isMuted: false, track: { mediaStream: camera } } : undefined,
	});

	it('lists the tracks we receive from a participant', () => {
		expect(subscribedTracksOf(publishing(true))).toEqual({
			camera: [
				{
					participant: expect.objectContaining({ identity: 'h-ada' }),
					publication: expect.objectContaining({ track: { mediaStream: camera } }),
				},
			],
			screen: [],
			microphone: [],
		});
	});

	it('leaves out what is published but not reaching us', () => {
		expect(subscribedTracksOf(publishing(false)).camera).toEqual([]);
	});
});
