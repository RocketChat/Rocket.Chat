import type { BackgroundEffect } from '@rocket.chat/ui-conference/window';
import type { LocalVideoTrack } from 'livekit-client';

import { blurRadiusFor } from './blurRadius.js';
import type { EffectSource } from './effectProcessor.js';
import { EFFECT_START_LIMIT_MS, applyEffect, processorOf, startEffect } from './effectProcessor.js';

type FrameListener = () => void;

const mockLibrary = {
	frames: true,
	transformers: [] as { frame: FrameListener }[],
	switches: [] as unknown[],
	released: 0,
};

jest.mock('./effectDiagnostics.js', () => ({
	effectCapabilities: () => ({
		streamProcessor: true,
		canvasCapture: true,
		offscreenCanvas: true,
		videoFrame: true,
		createImageBitmap: true,
		webgl2: true,
	}),
	logEffectsUnsupported: jest.fn(),
}));

jest.mock('./effectPicture.js', () => ({ effectPicture: async (url: string) => `blob:${url}` }));

// Frames come on their own once a processor is set or switched, unless `frames` is off; a picture under `/broken/` never loads.
jest.mock('@livekit/track-processors', () => {
	const later = (frame: FrameListener) => setTimeout(() => mockLibrary.frames && frame(), 10);

	class BackgroundTransformer {
		constructor(readonly options: { onFrameProcessed: FrameListener; imagePath?: string }) {
			mockLibrary.transformers.push(this);
		}

		frame() {
			this.options.onFrameProcessed();
		}

		async destroy() {
			mockLibrary.released += 1;
		}
	}

	class BackgroundProcessorWrapper {
		constructor(readonly transformer: BackgroundTransformer) {}

		async switchTo(options: { imagePath?: string }) {
			mockLibrary.switches.push(options);
			if (options.imagePath?.includes('/broken/')) {
				throw new Error('Failed to load background image');
			}
			later(() => this.transformer.frame());
		}
	}

	return { BackgroundTransformer, BackgroundProcessorWrapper };
});

const fakeTrack = () =>
	({
		mediaStreamTrack: { getSettings: () => ({ height: 720 }) },
		setProcessor: jest.fn(async (processor: { transformer: { options: { imagePath?: string } } }) => {
			if (processor.transformer.options.imagePath?.includes('/broken/')) {
				throw new Error('Failed to load background image');
			}
			setTimeout(() => mockLibrary.frames && mockLibrary.transformers.at(-1)?.frame(), 10);
		}),
		stopProcessor: jest.fn(async () => undefined),
	}) as unknown as LocalVideoTrack;

const source: EffectSource = {
	assets: {
		runtimeUrl: 'https://workspace/runtime',
		modelUrl: 'https://workspace/model',
		presets: [
			{ id: 'dusk', url: 'https://workspace/presets/dusk.jpg' },
			{ id: 'missing', url: 'https://workspace/broken/missing.jpg' },
		],
	},
	imageUrl: () => undefined,
	frameHeight: 720,
};

const sourceFor = async (frameHeight: number) => ({ ...source, frameHeight });

const BLUR: BackgroundEffect = { kind: 'blur', level: 'medium' };

const setVisibility = (visibilityState: DocumentVisibilityState) => {
	Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibilityState });
	document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => {
	jest.useFakeTimers();
	mockLibrary.frames = true;
	mockLibrary.transformers = [];
	mockLibrary.switches = [];
	mockLibrary.released = 0;
	setVisibility('visible');
});

afterEach(() => {
	jest.useRealTimers();
});

it('puts an effect on a camera once it has produced a frame', async () => {
	const track = fakeTrack();

	const starting = startEffect(track, BLUR, sourceFor);
	await jest.advanceTimersByTimeAsync(100);
	await starting;

	expect(processorOf(track)?.effect).toEqual(BLUR);
	expect(track.stopProcessor).not.toHaveBeenCalled();
});

it('leaves the camera without an effect that produces no frame within the start limit', async () => {
	mockLibrary.frames = false;
	const track = fakeTrack();

	const starting = startEffect(track, BLUR, sourceFor);
	starting.catch(() => undefined);
	await jest.advanceTimersByTimeAsync(EFFECT_START_LIMIT_MS + 1_000);
	await expect(starting).rejects.toThrow(`within ${EFFECT_START_LIMIT_MS}ms`);

	expect(processorOf(track)).toBeUndefined();
	expect(track.stopProcessor).toHaveBeenCalled();
});

/** A camera as the library's: it is held while a processor is put on it, and stopping the processor waits for that. */
const heldTrack = (putOn: Promise<void>) => {
	let held: Promise<unknown> = Promise.resolve();
	const events: string[] = [];
	const queued = (step: () => Promise<void> | void) => {
		const run = held.then(step);
		held = run.catch(() => undefined);
		return run;
	};
	const track = {
		mediaStreamTrack: { getSettings: () => ({ height: 720 }) },
		setProcessor: jest.fn(() =>
			queued(async () => {
				await putOn;
				events.push('put on');
			}),
		),
		stopProcessor: jest.fn(() =>
			queued(() => {
				events.push('taken off');
			}),
		),
	} as unknown as LocalVideoTrack;
	return { track, events };
};

it('fails at the start limit while the processor is still being put on the camera, and takes it off once it is there', async () => {
	let finish: () => void = () => undefined;
	const { track, events } = heldTrack(
		new Promise((resolve) => {
			finish = resolve;
		}),
	);

	const starting = startEffect(track, BLUR, sourceFor);
	starting.catch(() => undefined);
	await jest.advanceTimersByTimeAsync(EFFECT_START_LIMIT_MS + 1_000);
	await expect(starting).rejects.toThrow(`within ${EFFECT_START_LIMIT_MS}ms`);
	expect(processorOf(track)).toBeUndefined();

	finish();
	await jest.advanceTimersByTimeAsync(100);
	expect(events).toEqual(['put on', 'taken off']);
	expect(mockLibrary.released).toBe(0);
});

it('frees a processor the camera never took', async () => {
	const { track } = heldTrack(Promise.reject(new Error('The model could not be loaded')));

	await expect(startEffect(track, BLUR, sourceFor)).rejects.toThrow('The model could not be loaded');

	expect(processorOf(track)).toBeUndefined();
	expect(mockLibrary.released).toBe(1);
});

it('ends at once when it is abandoned while the processor is being put on the camera', async () => {
	const { track } = heldTrack(new Promise(() => undefined));
	const abandoned = new AbortController();

	const starting = startEffect(track, BLUR, sourceFor, abandoned.signal);
	starting.catch(() => undefined);
	await jest.advanceTimersByTimeAsync(100);
	abandoned.abort();

	await expect(starting).rejects.toThrow('no longer wanted');
	expect(processorOf(track)).toBeUndefined();
});

it('puts nothing on the camera when it is abandoned while what the effect needs is still loading', async () => {
	const track = fakeTrack();
	const abandoned = new AbortController();
	let loaded: (source: EffectSource) => void = () => undefined;
	const loading = new Promise<EffectSource>((resolve) => {
		loaded = resolve;
	});

	const starting = startEffect(track, BLUR, () => loading, abandoned.signal);
	starting.catch(() => undefined);
	abandoned.abort();
	await expect(starting).rejects.toThrow('no longer wanted');

	loaded(source);
	await jest.advanceTimersByTimeAsync(100);
	expect(track.setProcessor).not.toHaveBeenCalled();
	expect(processorOf(track)).toBeUndefined();
});

it('leaves the camera without an effect whose picture cannot be shown', async () => {
	const track = fakeTrack();

	await expect(startEffect(track, { kind: 'preset', id: 'missing' }, sourceFor)).rejects.toThrow('Failed to load background image');

	expect(processorOf(track)).toBeUndefined();
	expect(track.stopProcessor).toHaveBeenCalled();
});

it('counts the start limit while what the effect needs is still loading', async () => {
	const track = fakeTrack();

	const starting = startEffect(track, BLUR, () => new Promise<EffectSource>(() => undefined));
	starting.catch(() => undefined);
	await jest.advanceTimersByTimeAsync(EFFECT_START_LIMIT_MS + 1_000);
	await expect(starting).rejects.toThrow(`within ${EFFECT_START_LIMIT_MS}ms`);

	expect(track.setProcessor).not.toHaveBeenCalled();
});

it('does not count the time the page spends hidden', async () => {
	mockLibrary.frames = false;
	const track = fakeTrack();
	let settled = false;
	const starting = startEffect(track, BLUR, sourceFor).finally(() => {
		settled = true;
	});

	setVisibility('hidden');
	await jest.advanceTimersByTimeAsync(EFFECT_START_LIMIT_MS * 2);
	setVisibility('visible');
	await jest.advanceTimersByTimeAsync(1_000);
	expect(settled).toBe(false);

	mockLibrary.transformers.at(-1)?.frame();
	await starting;
	expect(processorOf(track)?.effect).toEqual(BLUR);
});

it('keeps the previous effect, and gives it back to the library, when the new picture cannot be shown', async () => {
	const track = fakeTrack();
	const starting = startEffect(track, BLUR, sourceFor);
	await jest.advanceTimersByTimeAsync(100);
	await starting;

	await expect(applyEffect(track, { kind: 'preset', id: 'missing' }, sourceFor)).rejects.toThrow('Failed to load background image');

	expect(processorOf(track)?.effect).toEqual(BLUR);
	expect(mockLibrary.switches.at(-1)).toEqual({ mode: 'background-blur', blurRadius: expect.any(Number) });
});

it('switches to a picture once a frame carries it', async () => {
	const track = fakeTrack();
	const starting = startEffect(track, BLUR, sourceFor);
	await jest.advanceTimersByTimeAsync(100);
	await starting;

	const switching = applyEffect(track, { kind: 'preset', id: 'dusk' }, sourceFor);
	await jest.advanceTimersByTimeAsync(5);
	expect(processorOf(track)?.effect).toEqual(BLUR);
	await jest.advanceTimersByTimeAsync(100);
	await switching;

	expect(processorOf(track)?.effect).toEqual({ kind: 'preset', id: 'dusk' });
	expect(mockLibrary.switches.at(-1)).toEqual({ mode: 'virtual-background', imagePath: 'blob:https://workspace/presets/dusk.jpg' });
});

it('follows a resolution change made during a switch that fails', async () => {
	const track = fakeTrack();
	const starting = startEffect(track, BLUR, sourceFor);
	await jest.advanceTimersByTimeAsync(100);
	await starting;

	let loaded: (source: EffectSource) => void = () => undefined;
	const switching = applyEffect(
		track,
		{ kind: 'preset', id: 'missing' },
		() =>
			new Promise<EffectSource>((resolve) => {
				loaded = resolve;
			}),
	);
	switching.catch(() => undefined);
	await processorOf(track)?.matchFrameHeight(360);
	loaded(source);

	await expect(switching).rejects.toThrow('Failed to load background image');
	expect(mockLibrary.switches.at(-1)).toEqual({ mode: 'background-blur', blurRadius: blurRadiusFor('medium', 360) });
});
