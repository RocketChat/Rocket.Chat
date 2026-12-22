import type {
	AlphaRange,
	BackgroundOptions,
	BackgroundProcessorWrapper,
	BackgroundTransformer,
	SwitchBackgroundProcessorOptions,
} from '@livekit/track-processors';
import { Emitter } from '@rocket.chat/emitter';
import type { BackgroundEffect } from '@rocket.chat/ui-conference/window';
import type { LocalVideoTrack } from 'livekit-client';

import { blurRadiusFor } from './blurRadius.js';
import { effectCapabilities, logEffectsUnsupported } from './effectDiagnostics.js';
import { effectPicture } from './effectPicture.js';
import type { BackgroundEffectAssets } from './useBackgroundEffectAssets.js';

export const EFFECT_START_LIMIT_MS = 15_000;

export const EFFECT_STALL_LIMIT_MS = 5_000;

const STALL_CHECK_MS = 1_000;

/** Confidence below the low end is background and above the high end is the person, trimming the halo. */
const ALPHA_RANGE: AlphaRange = [0.2, 0.8];

let supported: boolean | undefined;

/** The library's own `supportsBackgroundProcessors`, repeated here so asking does not load the library. */
const checkSupport = () => {
	const capabilities = effectCapabilities();
	const { streamProcessor, canvasCapture, offscreenCanvas, videoFrame, createImageBitmap: imageBitmap, webgl2 } = capabilities;
	const canSegment = offscreenCanvas && videoFrame && imageBitmap && webgl2;
	const isSupported = canSegment && (streamProcessor || canvasCapture);
	if (!isSupported) {
		logEffectsUnsupported(capabilities);
	}
	return isSupported;
};

export const supportsBackgroundEffects = (): boolean => {
	supported ??= (() => {
		try {
			return checkSupport();
		} catch (err) {
			logEffectsUnsupported(String(err));
			return false;
		}
	})();
	return supported;
};

type EffectLibrary = {
	Wrapper: typeof BackgroundProcessorWrapper;
	Transformer: typeof BackgroundTransformer;
};

let library: Promise<EffectLibrary> | undefined;

/** Loaded on the first effect applied, so calls without one never download it. */
const loadLibrary = () => {
	library ??= import('@livekit/track-processors').then(
		({ BackgroundProcessorWrapper, BackgroundTransformer }) => ({
			Wrapper: BackgroundProcessorWrapper,
			Transformer: BackgroundTransformer,
		}),
		(err) => {
			library = undefined;
			throw err;
		},
	);
	return library;
};

export type EffectSource = {
	assets: BackgroundEffectAssets;
	imageUrl: (id: string) => string | undefined;
	frameHeight: number;
};

const optionsFor = async (
	effect: BackgroundEffect,
	{ assets, imageUrl, frameHeight }: EffectSource,
): Promise<SwitchBackgroundProcessorOptions> => {
	switch (effect.kind) {
		case 'blur':
			return { mode: 'background-blur', blurRadius: blurRadiusFor(effect.level, frameHeight) };
		case 'preset': {
			const url = assets.presets.find((preset) => preset.id === effect.id)?.url;
			if (!url) {
				throw new Error(`No preset background ${effect.id}`);
			}
			return { mode: 'virtual-background', imagePath: await effectPicture(url) };
		}
		case 'image': {
			const url = imageUrl(effect.id);
			if (!url) {
				throw new Error('The background picture is no longer available');
			}
			return { mode: 'virtual-background', imagePath: await effectPicture(url) };
		}
		default:
			return { mode: 'disabled' };
	}
};

const transformerOptionsFor = (options: SwitchBackgroundProcessorOptions): BackgroundOptions => {
	switch (options.mode) {
		case 'background-blur':
			return { blurRadius: options.blurRadius };
		case 'virtual-background':
			return { imagePath: options.imagePath };
		default:
			return { backgroundDisabled: true };
	}
};

/** Calls back once the page has been visible for `ms` in total. */
const visibleTimeout = (ms: number, onTimeout: () => void) => {
	let spent = 0;
	let last = performance.now();
	const restartClock = () => {
		last = performance.now();
	};
	const stop = () => {
		clearInterval(interval);
		document.removeEventListener('visibilitychange', restartClock);
	};
	const interval = setInterval(() => {
		const now = performance.now();
		if (document.visibilityState === 'visible') {
			spent += now - last;
		}
		last = now;
		if (spent >= ms) {
			stop();
			onTimeout();
		}
	}, 250);
	document.addEventListener('visibilitychange', restartClock);
	return stop;
};

/**
 * Settles as `steps` does, or rejects once the page has been visible for the start limit, or as soon as the start is
 * `abandoned`. From then on `inTime` answers false, for `steps` to stop before changing anything.
 */
const withinStartLimit = async <T>(steps: (inTime: () => boolean) => Promise<T>, abandoned?: AbortSignal): Promise<T> => {
	let over = false;
	let cancel: () => void = () => undefined;
	const limit = new Promise<never>((_resolve, reject) => {
		const end = (reason: string) => {
			over = true;
			reject(new Error(reason));
		};
		const onAbandoned = () => end('The background effect is no longer wanted');
		const stopClock = visibleTimeout(EFFECT_START_LIMIT_MS, () =>
			end(`The background effect was not in place within ${EFFECT_START_LIMIT_MS}ms`),
		);
		abandoned?.addEventListener('abort', onAbandoned);
		cancel = () => {
			stopClock();
			abandoned?.removeEventListener('abort', onAbandoned);
		};
		if (abandoned?.aborted) {
			onAbandoned();
		}
	});
	try {
		return await Promise.race([steps(() => !over), limit]);
	} finally {
		cancel();
	}
};

const tooLate = () => new Error('Past the start limit');

const changes = new Emitter<{ change: void }>();

/** Told when a camera gains or loses its processor, and when a processor's effect changes. */
export const onEffectProcessorChange = (listener: () => void) => changes.on('change', listener);

export class EffectProcessor {
	readonly processor: BackgroundProcessorWrapper;

	private readonly transformer: BackgroundTransformer;

	/** Whether it has produced a frame yet: once it has, a camera restart sends no unprocessed frame. */
	framed = false;

	private current: BackgroundEffect;

	private options: SwitchBackgroundProcessorOptions;

	private frameHeight: number;

	/** The camera's frame height as last told, which may be ahead of `frameHeight` while a switch is under way. */
	private latestFrameHeight: number;

	private switching = false;

	private lastFrameAt = 0;

	private readonly waiters = new Set<() => void>();

	static async create(effect: BackgroundEffect, source: EffectSource): Promise<EffectProcessor> {
		if (!supportsBackgroundEffects()) {
			throw new Error('This browser cannot run background effects');
		}
		const [library, options] = await Promise.all([loadLibrary(), optionsFor(effect, source)]);
		return new EffectProcessor(effect, options, source, library);
	}

	private constructor(
		effect: BackgroundEffect,
		options: SwitchBackgroundProcessorOptions,
		source: EffectSource,
		{ Wrapper, Transformer }: EffectLibrary,
	) {
		this.current = effect;
		this.options = options;
		this.frameHeight = source.frameHeight;
		this.latestFrameHeight = source.frameHeight;
		this.transformer = new Transformer({
			...transformerOptionsFor(options),
			assetPaths: { tasksVisionFileSet: source.assets.runtimeUrl, modelAssetPath: source.assets.modelUrl },
			alphaRange: ALPHA_RANGE,
			temporalSmoothing: true,
			onFrameProcessed: () => {
				this.framed = true;
				this.lastFrameAt = performance.now();
				const waiting = [...this.waiters];
				this.waiters.clear();
				waiting.forEach((resolve) => resolve());
			},
		});
		this.processor = new Wrapper(this.transformer, 'background-processor');
	}

	/** Frees what a processor no camera took had set up, which stopping the camera's processor does not reach. */
	async release(): Promise<void> {
		await this.transformer.destroy();
	}

	get effect(): BackgroundEffect {
		return this.current;
	}

	nextFrame(): Promise<void> {
		return new Promise((resolve) => {
			this.waiters.add(resolve);
		});
	}

	/**
	 * The previous effect stays on screen until the new one is ready, and stays on when the new one is not in place
	 * within the start limit.
	 */
	async switchTo(effect: BackgroundEffect, loadSource: () => Promise<EffectSource>): Promise<void> {
		this.switching = true;
		try {
			const { options, frameHeight } = await withinStartLimit(async (inTime) => {
				const source = await loadSource();
				const next = await optionsFor(effect, source);
				if (!inTime()) {
					throw tooLate();
				}
				await this.processor.switchTo(next);
				await this.nextFrame();
				return { options: next, frameHeight: source.frameHeight };
			});
			this.current = effect;
			this.options = options;
			this.frameHeight = frameHeight;
		} catch (err) {
			// The library keeps the options it was last given, and a camera restart loads them again.
			await this.processor.switchTo(this.options).catch(() => undefined);
			this.switching = false;
			await this.matchFrameHeight(this.latestFrameHeight).catch(() => undefined);
			throw err;
		} finally {
			this.switching = false;
		}
		changes.emit('change');
	}

	/** Keeps a blur the same share of the picture when the camera's resolution changes. */
	async matchFrameHeight(frameHeight: number): Promise<void> {
		this.latestFrameHeight = frameHeight;
		if (this.switching || this.current.kind !== 'blur' || frameHeight === this.frameHeight) {
			return;
		}
		const options: SwitchBackgroundProcessorOptions = {
			mode: 'background-blur',
			blurRadius: blurRadiusFor(this.current.level, frameHeight),
		};
		await this.processor.switchTo(options);
		this.frameHeight = frameHeight;
		this.options = options;
	}

	/**
	 * Calls back once when no frame has come for the stall limit. Time spent hidden or `idle` does not count: neither
	 * produces frames.
	 */
	watchStall(idle: () => boolean, onStall: () => void): () => void {
		const resetClock = () => {
			this.lastFrameAt = performance.now();
		};
		const stop = () => {
			clearInterval(interval);
			document.removeEventListener('visibilitychange', resetClock);
		};
		const interval = setInterval(() => {
			if (document.visibilityState !== 'visible' || idle()) {
				resetClock();
				return;
			}
			if (performance.now() - this.lastFrameAt > EFFECT_STALL_LIMIT_MS) {
				stop();
				onStall();
			}
		}, STALL_CHECK_MS);
		resetClock();
		document.addEventListener('visibilitychange', resetClock);
		return stop;
	}
}

const processors = new WeakMap<LocalVideoTrack, EffectProcessor>();

export const processorOf = (track: LocalVideoTrack | undefined) => (track ? processors.get(track) : undefined);

export const attachProcessor = (track: LocalVideoTrack, effectProcessor: EffectProcessor) => {
	processors.set(track, effectProcessor);
	changes.emit('change');
};

export const forgetProcessor = (track: LocalVideoTrack) => {
	processors.delete(track);
	changes.emit('change');
};

const DEFAULT_FRAME_HEIGHT = 720;

export const frameHeightOf = (track: LocalVideoTrack | undefined) => track?.mediaStreamTrack.getSettings().height ?? DEFAULT_FRAME_HEIGHT;

export type EffectSourceLoader = (frameHeight: number) => Promise<EffectSource>;

/** Takes a processor that did not start off its camera, whether or not the camera ever took it. */
const discardProcessor = async (track: LocalVideoTrack, processor: EffectProcessor, taken: Promise<boolean>): Promise<void> => {
	// Asked for before the camera is known to have taken it, so nothing asked of the camera later comes in between.
	const stopped = track.stopProcessor().catch(() => undefined);
	if (!(await taken)) {
		await processor.release().catch(() => undefined);
	}
	await stopped;
};

/**
 * Puts an effect on a camera without one. Rejects if it is not in place within the start limit, or as soon as the start
 * is `abandoned`, leaving the camera without one.
 */
export const startEffect = async (
	track: LocalVideoTrack,
	effect: BackgroundEffect,
	sourceFor: EffectSourceLoader,
	abandoned?: AbortSignal,
): Promise<void> => {
	let started: { processor: EffectProcessor; taken: Promise<boolean> } | undefined;
	let taking = false;
	try {
		await withinStartLimit(async (inTime) => {
			const next = await EffectProcessor.create(effect, await sourceFor(frameHeightOf(track)));
			if (!inTime()) {
				throw tooLate();
			}
			attachProcessor(track, next);
			taking = true;
			const setting = track.setProcessor(next.processor);
			const settled = (taken: boolean) => () => {
				taking = false;
				return taken;
			};
			started = { processor: next, taken: setting.then(settled(true), settled(false)) };
			await setting;
			await next.nextFrame();
		}, abandoned);
	} catch (err) {
		if (started) {
			forgetProcessor(track);
			const discarded = discardProcessor(track, started.processor, started.taken);
			// The library holds the camera until it is done putting the processor there, however long that takes.
			if (!taking) {
				await discarded;
			}
		}
		throw err;
	}
};

/** Rejects if the effect is not in place within the start limit, leaving a running processor on its previous effect. */
export const applyEffect = async (track: LocalVideoTrack, effect: BackgroundEffect, sourceFor: EffectSourceLoader): Promise<void> => {
	const current = processorOf(track);

	if (effect.kind === 'none') {
		if (current) {
			forgetProcessor(track);
			await track.stopProcessor();
		}
		return;
	}

	if (current) {
		await current.switchTo(effect, () => sourceFor(frameHeightOf(track)));
		return;
	}

	await startEffect(track, effect, sourceFor);
};
