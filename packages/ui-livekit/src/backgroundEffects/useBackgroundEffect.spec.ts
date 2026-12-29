import type { BackgroundEffect } from '@rocket.chat/ui-conference/window';
import { act, renderHook } from '@testing-library/react';
import type { LocalVideoTrack } from 'livekit-client';

import { useBackgroundEffect } from './useBackgroundEffect.js';

const selectBackgroundEffect = jest.fn();
const mockAddImage = jest.fn();
const mockProcessedTrack = jest.fn<MediaStreamTrack | undefined, []>();

const BLUR: BackgroundEffect = { kind: 'blur', level: 'medium' };
const PRESET: BackgroundEffect = { kind: 'preset', id: 'dusk-light' };

jest.mock('@rocket.chat/ui-conference/window', () => ({
	NO_BACKGROUND_EFFECT: { kind: 'none' },
	isSameEffect: (a?: BackgroundEffect, b?: BackgroundEffect) => JSON.stringify(a) === JSON.stringify(b),
	useBackgroundEffectPreference: () => ({
		backgroundEffect: { kind: 'blur', level: 'medium' },
		backgroundHistory: [],
		selectBackgroundEffect,
		forgetBackgroundEffect: jest.fn(),
	}),
	useBackgroundImages: () => ({
		images: [],
		loaded: true,
		whenLoaded: async () => undefined,
		imageLimit: 5,
		addImage: mockAddImage,
		removeImage: jest.fn(),
		getImageUrl: () => undefined,
	}),
}));
jest.mock('@rocket.chat/ui-contexts', () => ({ useToastMessageDispatch: () => jest.fn() }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('./useBackgroundEffectAssets.js', () => ({ useBackgroundEffectAssets: () => ({ assets: undefined, load: jest.fn() }) }));
jest.mock('./effectProcessor.js', () => ({ applyEffect: jest.fn(), supportsBackgroundEffects: () => true }));
jest.mock('./useEffectProcessor.js', () => ({ useEffectProcessor: () => ({}), useProcessedTrack: () => mockProcessedTrack() }));
jest.mock('./useBlurFollowsFrameHeight.js', () => ({ useBlurFollowsFrameHeight: () => undefined }));
jest.mock('./useEffectStallWatchdog.js', () => ({ useEffectStallWatchdog: () => undefined }));

beforeEach(() => {
	selectBackgroundEffect.mockReset();
	mockAddImage.mockReset();
	mockProcessedTrack.mockReset();
});

const PICTURE = { id: 'mine', name: 'room.png', url: 'blob:mine' };

/** A camera starting with the effect chosen, and a picture added just before, each finished by hand. */
const startCameraWhilePictureIsPrepared = () => {
	const { result } = renderHook(() => useBackgroundEffect({}));
	let pictureReady: (image: typeof PICTURE) => void = () => undefined;
	let finishStart: (published: boolean) => void = () => undefined;
	let starting: Promise<boolean> = Promise.resolve(false);
	mockAddImage.mockReturnValue(
		new Promise((resolve) => {
			pictureReady = resolve;
		}),
	);

	act(() => result.current.selection.addImage(new File([], PICTURE.name)));
	act(() => {
		starting = result.current.holdChoicesWhile(
			() =>
				new Promise((resolve) => {
					finishStart = resolve;
				}),
		);
	});

	return {
		result,
		pictureIsReady: () => act(async () => pictureReady(PICTURE)),
		startEnds: (published: boolean) =>
			act(async () => {
				finishStart(published);
				await starting;
			}),
	};
};

it('chooses a picture that became ready while a camera was starting, once the start is over', async () => {
	const { result, pictureIsReady, startEnds } = startCameraWhilePictureIsPrepared();

	await pictureIsReady();
	expect(result.current.selection.applying).toEqual(BLUR);
	expect(selectBackgroundEffect).not.toHaveBeenCalled();

	await startEnds(true);
	expect(selectBackgroundEffect).toHaveBeenCalledWith({ kind: 'image', id: PICTURE.id });
});

it('leaves that picture unchosen when another choice was made while it waited', async () => {
	const { result, pictureIsReady, startEnds } = startCameraWhilePictureIsPrepared();

	await pictureIsReady();
	act(() => result.current.selection.select(PRESET));
	await startEnds(true);

	expect(selectBackgroundEffect).not.toHaveBeenCalled();
});

it('chooses a picture at once when nothing is being put in place', async () => {
	const { result } = renderHook(() => useBackgroundEffect({}));
	mockAddImage.mockResolvedValue(PICTURE);

	await act(async () => result.current.selection.addImage(new File([], PICTURE.name)));

	expect(selectBackgroundEffect).toHaveBeenCalledWith({ kind: 'image', id: PICTURE.id });
});

// A choice made meanwhile would be blamed for the failure of the effect the camera is starting with.
const EARLIER = { id: 'earlier', name: 'desk.png', url: 'blob:earlier' };
const LATER = { id: 'later', name: 'shelf.png', url: 'blob:later' };

/** Two pictures added one after the other, each ready when told. */
const addTwoPictures = () => {
	const { result } = renderHook(() => useBackgroundEffect({}));
	const ready: Record<string, () => void> = {};
	mockAddImage.mockImplementation(
		(file: File) =>
			new Promise((resolve) => {
				const picture = file.name === EARLIER.name ? EARLIER : LATER;
				ready[picture.id] = () => resolve(picture);
			}),
	);

	act(() => result.current.selection.addImage(new File([], EARLIER.name)));
	act(() => result.current.selection.addImage(new File([], LATER.name)));

	return { result, isReady: (picture: typeof EARLIER) => act(async () => ready[picture.id]()) };
};

it.each([
	['first', [EARLIER, LATER]],
	['last', [LATER, EARLIER]],
])('chooses the picture added last of two being prepared, when the other is ready %s', async (_order, order) => {
	const { isReady } = addTwoPictures();

	await isReady(order[0]);
	await isReady(order[1]);

	expect(selectBackgroundEffect).toHaveBeenCalledTimes(1);
	expect(selectBackgroundEffect).toHaveBeenCalledWith({ kind: 'image', id: LATER.id });
});

it.each([
	['first', [EARLIER, LATER]],
	['last', [LATER, EARLIER]],
])('chooses the picture added last after a camera start, when the other was ready %s', async (_order, order) => {
	const { result, isReady } = addTwoPictures();
	let finishStart: (published: boolean) => void = () => undefined;
	let starting: Promise<boolean> = Promise.resolve(false);
	act(() => {
		starting = result.current.holdChoicesWhile(
			() =>
				new Promise((resolve) => {
					finishStart = resolve;
				}),
		);
	});

	await isReady(order[0]);
	await isReady(order[1]);
	expect(selectBackgroundEffect).not.toHaveBeenCalled();

	await act(async () => {
		finishStart(true);
		await starting;
	});
	expect(selectBackgroundEffect).toHaveBeenCalledTimes(1);
	expect(selectBackgroundEffect).toHaveBeenCalledWith({ kind: 'image', id: LATER.id });
});

it('holds every choice while a camera starts with the effect chosen', async () => {
	const { result } = renderHook(() => useBackgroundEffect({}));
	let finish: (published: boolean) => void = () => undefined;
	let starting: Promise<boolean> = Promise.resolve(false);

	act(() => {
		starting = result.current.holdChoicesWhile(
			() =>
				new Promise((resolve) => {
					finish = resolve;
				}),
		);
	});

	expect(result.current.selection.applying).toEqual(BLUR);
	act(() => result.current.selection.select(PRESET));
	expect(selectBackgroundEffect).not.toHaveBeenCalled();

	await act(async () => {
		finish(true);
		await starting;
	});

	expect(result.current.selection.applying).toBeUndefined();
	act(() => result.current.selection.select(PRESET));
	expect(selectBackgroundEffect).toHaveBeenCalledWith(PRESET);
});

describe('self-view', () => {
	const originalMediaStream = globalThis.MediaStream;

	beforeAll(() => {
		globalThis.MediaStream = class {
			constructor(private readonly tracks: MediaStreamTrack[]) {}

			getVideoTracks() {
				return this.tracks;
			}
		} as unknown as typeof MediaStream;
	});

	afterAll(() => {
		globalThis.MediaStream = originalMediaStream;
	});

	const makeMediaTrack = (id: string) => ({ id }) as MediaStreamTrack;

	/** A camera in a call, whose capture is replaced as a change of resolution or device does. */
	const showCamera = async () => {
		const track = { mediaStream: new MediaStream([makeMediaTrack('first')]) } as LocalVideoTrack;
		const { result, rerender } = renderHook(() => useBackgroundEffect({ track }));
		await act(async () => undefined);

		return {
			result,
			track,
			restartCamera: () => {
				track.mediaStream = new MediaStream([makeMediaTrack('restarted')]);
				rerender();
			},
		};
	};

	it('shows the new capture each time the camera restarts without an effect', async () => {
		const { result, track, restartCamera } = await showCamera();
		const first = result.current.selfViewStream;
		expect(first).toBe(track.mediaStream);

		restartCamera();
		const second = result.current.selfViewStream;
		expect(second).toBe(track.mediaStream);
		expect(second).not.toBe(first);

		restartCamera();
		expect(result.current.selfViewStream).toBe(track.mediaStream);
		expect(result.current.selfViewStream).not.toBe(second);
	});

	it('keeps showing the same processed stream when the camera restarts under an effect', async () => {
		const processed = makeMediaTrack('processed');
		mockProcessedTrack.mockReturnValue(processed);
		const { result, restartCamera } = await showCamera();
		const shown = result.current.selfViewStream;
		expect(shown?.getVideoTracks()).toEqual([processed]);

		restartCamera();

		expect(result.current.selfViewStream).toBe(shown);
	});

	it('goes back to the camera when the effect is removed', async () => {
		mockProcessedTrack.mockReturnValue(makeMediaTrack('processed'));
		const { result, track, restartCamera } = await showCamera();

		mockProcessedTrack.mockReturnValue(undefined);
		restartCamera();

		expect(result.current.selfViewStream).toBe(track.mediaStream);
	});
});
