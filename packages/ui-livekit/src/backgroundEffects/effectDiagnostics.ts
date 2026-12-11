import type { LocalVideoTrack } from 'livekit-client';

/** What the browser offers of each thing an effect needs. */
export const effectCapabilities = () => {
	const gl = document.createElement('canvas').getContext('webgl2');
	gl?.getExtension('WEBGL_lose_context')?.loseContext();
	return {
		streamProcessor: 'MediaStreamTrackGenerator' in globalThis && 'MediaStreamTrackProcessor' in globalThis,
		canvasCapture: typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype,
		offscreenCanvas: typeof OffscreenCanvas !== 'undefined',
		videoFrame: typeof VideoFrame !== 'undefined',
		createImageBitmap: typeof createImageBitmap !== 'undefined',
		webgl2: Boolean(gl),
	};
};

const graphicsRenderer = (): string | undefined => {
	const gl = document.createElement('canvas').getContext('webgl2');
	if (!gl) {
		return undefined;
	}
	const info = gl.getExtension('WEBGL_debug_renderer_info');
	const renderer = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
	gl.getExtension('WEBGL_lose_context')?.loseContext();
	return String(renderer);
};

const attempt = <T>(read: () => T): T | string => {
	try {
		return read();
	} catch (err) {
		return `unreadable: ${String(err)}`;
	}
};

const describeCamera = (track: LocalVideoTrack) => {
	const { width, height, frameRate } = track.mediaStreamTrack.getSettings();
	return {
		width,
		height,
		frameRate,
		readyState: track.mediaStreamTrack.readyState,
		muted: track.isMuted,
		hasProcessor: Boolean(track.getProcessor()),
	};
};

const describeEnvironment = (track?: LocalVideoTrack) => ({
	capabilities: attempt(effectCapabilities),
	graphics: attempt(graphicsRenderer),
	camera: track ? attempt(() => describeCamera(track)) : 'none',
	pageVisibility: document.visibilityState,
	userAgent: navigator.userAgent,
});

/** Leaves on the console why an effect failed, and what the browser and the camera looked like when it did. */
export const logEffectFailure = (what: string, err: unknown, track?: LocalVideoTrack) => {
	console.error(`[background effects] ${what}:`, err, `\nenvironment: ${JSON.stringify(describeEnvironment(track), null, 2)}`);
};

/** Leaves on the console which missing capability keeps this browser from running effects. */
export const logEffectsUnsupported = (reason: unknown) => {
	console.warn(`[background effects] not supported by this browser: ${JSON.stringify(reason, null, 2)}`, navigator.userAgent);
};
