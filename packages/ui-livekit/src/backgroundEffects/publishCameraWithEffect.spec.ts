import { EventEmitter } from 'node:events';

import type { LocalParticipant, Room } from 'livekit-client';
import { RoomEvent } from 'livekit-client';

import { startEffect } from './effectProcessor.js';
import { publishCameraWithEffect } from './publishCameraWithEffect.js';
import type { BackgroundEffectControl } from './useBackgroundEffect.js';

const mockTrack = { stop: jest.fn() };
const mockCapture = jest.fn();

jest.mock('livekit-client', () => ({
	...jest.requireActual('livekit-client'),
	createLocalVideoTrack: () => mockCapture(),
}));

jest.mock('./effectProcessor.js', () => ({ startEffect: jest.fn(), forgetProcessor: jest.fn() }));

const background = { wanted: { kind: 'blur', level: 'light' }, sourceFor: jest.fn() } as unknown as BackgroundEffectControl;

const setUp = () => {
	const room = Object.assign(new EventEmitter(), { options: { videoCaptureDefaults: {} } }) as unknown as Room;
	const localParticipant = {
		getTrackPublication: jest.fn((): { videoTrack: object } | undefined => undefined),
		unpublishTrack: jest.fn(async () => undefined),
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
	mockCapture.mockResolvedValue(mockTrack);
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

it('stops the camera at once when the call is left while its effect starts', async () => {
	const { room, localParticipant, publish } = setUp();
	jest.mocked(startEffect).mockImplementation(
		(_track, _effect, _sourceFor, abandoned) =>
			new Promise((_resolve, reject) => {
				abandoned?.addEventListener('abort', () => reject(new Error('No longer wanted')));
			}),
	);

	const published = publish();
	await Promise.resolve();
	room.emit(RoomEvent.Disconnected);

	await expect(published).resolves.toBe(false);
	expect(mockTrack.stop).toHaveBeenCalled();
	expect(localParticipant.publishTrack).not.toHaveBeenCalled();
});

it('stops a camera opened after the call was left, without starting its effect', async () => {
	const { room, publish } = setUp();
	mockCapture.mockImplementation(async () => {
		room.emit(RoomEvent.Disconnected);
		return mockTrack;
	});

	await expect(publish()).resolves.toBe(false);

	expect(startEffect).not.toHaveBeenCalled();
	expect(mockTrack.stop).toHaveBeenCalled();
});

it('ends at once when the call is left while the camera is still opening, and stops it once open', async () => {
	const { room, publish } = setUp();
	let open: (track: typeof mockTrack) => void = () => undefined;
	mockCapture.mockReturnValue(
		new Promise((resolve) => {
			open = resolve;
		}),
	);

	const published = publish();
	room.emit(RoomEvent.Disconnected);
	await expect(published).resolves.toBe(false);
	expect(mockTrack.stop).not.toHaveBeenCalled();

	open(mockTrack);
	await Promise.resolve();
	expect(startEffect).not.toHaveBeenCalled();
	expect(mockTrack.stop).toHaveBeenCalled();
});

it('does not report a camera that could not be opened after the call was left', async () => {
	const { room, publish } = setUp();
	mockCapture.mockImplementation(async () => {
		room.emit(RoomEvent.Disconnected);
		throw new Error('Permission denied');
	});

	await expect(publish()).resolves.toBe(false);
});

it('reports a camera that could not be opened in the call', async () => {
	const { publish } = setUp();
	mockCapture.mockRejectedValue(new Error('Permission denied'));

	await expect(publish()).rejects.toThrow('Permission denied');
});

// A publish begun after leaving waits for the next join, and would put this camera in it.
it('does not publish when the call is left while the muted camera is taken down', async () => {
	const { room, localParticipant, publish } = setUp();
	localParticipant.getTrackPublication.mockReturnValue({ videoTrack: {} });
	localParticipant.unpublishTrack.mockImplementation(async () => {
		room.emit(RoomEvent.Disconnected);
	});

	await expect(publish()).resolves.toBe(false);

	expect(localParticipant.publishTrack).not.toHaveBeenCalled();
	expect(mockTrack.stop).toHaveBeenCalled();
});
