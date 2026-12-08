import { EventEmitter } from 'node:events';

import type { LocalParticipant, Room } from 'livekit-client';
import { RoomEvent } from 'livekit-client';

import { startEffect } from './effectProcessor.js';
import { publishCameraWithEffect } from './publishCameraWithEffect.js';
import type { BackgroundEffectControl } from './useBackgroundEffect.js';

const mockTrack = { stop: jest.fn() };

jest.mock('livekit-client', () => ({
	...jest.requireActual('livekit-client'),
	createLocalVideoTrack: async () => mockTrack,
}));

jest.mock('./effectProcessor.js', () => ({ startEffect: jest.fn(), forgetProcessor: jest.fn() }));

const background = { wanted: { kind: 'blur', level: 'light' }, sourceFor: jest.fn() } as unknown as BackgroundEffectControl;

const setUp = () => {
	const room = Object.assign(new EventEmitter(), { options: { videoCaptureDefaults: {} } }) as unknown as Room;
	const localParticipant = {
		getTrackPublication: () => undefined,
		unpublishTrack: jest.fn(),
		publishTrack: jest.fn(async () => undefined),
	};
	return {
		room,
		localParticipant,
		publish: () => publishCameraWithEffect(room, localParticipant as unknown as LocalParticipant, background, undefined),
	};
};

beforeEach(() => {
	jest.clearAllMocks();
	jest.mocked(startEffect).mockResolvedValue(undefined);
});

it('publishes the camera once its effect is in place', async () => {
	const { localParticipant, publish } = setUp();

	await expect(publish()).resolves.toBe(true);

	expect(localParticipant.publishTrack).toHaveBeenCalledWith(mockTrack, expect.anything());
	expect(mockTrack.stop).not.toHaveBeenCalled();
});

// The room is reused for the next join, where this camera was never asked for.
it('stops the camera rather than publish it when the call is left while its effect starts', async () => {
	const { room, localParticipant, publish } = setUp();
	jest.mocked(startEffect).mockImplementation(async () => {
		room.emit(RoomEvent.Disconnected);
	});

	await expect(publish()).resolves.toBe(false);

	expect(localParticipant.publishTrack).not.toHaveBeenCalled();
	expect(mockTrack.stop).toHaveBeenCalled();
});

it('reports a failed start in the call, and stops the camera', async () => {
	const { publish } = setUp();
	jest.mocked(startEffect).mockRejectedValue(new Error('No frame'));

	await expect(publish()).rejects.toThrow('No frame');

	expect(mockTrack.stop).toHaveBeenCalled();
});

it('does not report a start that failed because the call was left', async () => {
	const { room, publish } = setUp();
	jest.mocked(startEffect).mockImplementation(async () => {
		room.emit(RoomEvent.Disconnected);
		throw new Error('Got disconnected');
	});

	await expect(publish()).resolves.toBe(false);

	expect(mockTrack.stop).toHaveBeenCalled();
});
