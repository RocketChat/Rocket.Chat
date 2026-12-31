import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import type { BackgroundEffect, BackgroundEffectSelection, BackgroundPreset } from '@rocket.chat/ui-conference/window';
import { NO_BACKGROUND_EFFECT, isSameEffect, useBackgroundEffectPreference, useBackgroundImages } from '@rocket.chat/ui-conference/window';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import type { LocalVideoTrack } from 'livekit-client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { logEffectFailure } from './effectDiagnostics.js';
import type { EffectSourceLoader } from './effectProcessor.js';
import { applyEffect, supportsBackgroundEffects } from './effectProcessor.js';
import { useBackgroundEffectAssets } from './useBackgroundEffectAssets.js';
import { useBlurFollowsFrameHeight } from './useBlurFollowsFrameHeight.js';
import { useEffectProcessor, useProcessedTrack } from './useEffectProcessor.js';
import { useEffectStallWatchdog } from './useEffectStallWatchdog.js';

const MEDIUM_BLUR: BackgroundEffect = { kind: 'blur', level: 'medium' };

export type UseBackgroundEffectOptions = {
	/** Absent while the camera is off. */
	track?: LocalVideoTrack;
	/** Resolves once the camera is off. Without it, a running effect is not watched for stalls. */
	onStalled?: () => Promise<void>;
};

export type BackgroundEffectControl = {
	selection: BackgroundEffectSelection;
	/** The effect the camera must carry: the one chosen, until it fails or cannot run here. */
	wanted: BackgroundEffect;
	/** Whether the camera may not go out as it is: it needs `wanted`, or the participant's word to go without an effect. */
	cameraNeedsEffect: boolean;
	sourceFor: EffectSourceLoader;
	/** Runs a camera start with `wanted`, holding every choice until it settles, as a switch does. */
	holdChoicesWhile: (start: () => Promise<boolean>) => Promise<boolean>;
	selfViewStream?: MediaStream;
	/** The effect stays remembered, but this call goes on without one. */
	reportStartFailure: () => void;
	/** The effect chosen failed or cannot run here, and the participant has not yet agreed to a camera without it. */
	bareCameraUnconfirmed: boolean;
	confirmBareCamera: () => void;
};

/**
 * The background effect of one camera, preview or call. A choice is remembered once it is in place, or at once while the
 * camera is off; a failure leaves it alone. An effect chosen that this browser cannot run, or whose picture is gone,
 * counts as failed.
 */
export const useBackgroundEffect = ({ track, onStalled }: UseBackgroundEffectOptions): BackgroundEffectControl => {
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();
	const { assets, load: loadAssets } = useBackgroundEffectAssets();
	const { backgroundEffect, backgroundHistory, selectBackgroundEffect, forgetBackgroundEffect } = useBackgroundEffectPreference();
	const { images, loaded: imagesLoaded, whenLoaded: imagesLoad, imageLimit, addImage, removeImage, getImageUrl } = useBackgroundImages();
	const supported = supportsBackgroundEffects();

	/** Pictures and presets count as available until known otherwise. */
	const available = useCallback(
		(effect: BackgroundEffect) =>
			!(effect.kind === 'image' && imagesLoaded && !images.some((image) => image.id === effect.id)) &&
			!(effect.kind === 'preset' && assets && !assets.presets.some((preset) => preset.id === effect.id)),
		[images, imagesLoaded, assets],
	);
	const usableHistory = useMemo(() => backgroundHistory.filter(available), [backgroundHistory, available]);

	const [reportedFailure, setFailure] = useState<'unconfirmed' | 'confirmed'>();
	const [applying, setApplying] = useState<BackgroundEffect>();
	const runnable = backgroundEffect.kind === 'none' || (supported && available(backgroundEffect));
	const failure = reportedFailure ?? (runnable ? undefined : 'unconfirmed');
	const failed = failure !== undefined;

	const wanted = failed ? NO_BACKGROUND_EFFECT : backgroundEffect;

	const running = useEffectProcessor(track).effect ?? NO_BACKGROUND_EFFECT;
	const shown = track ? running : wanted;

	const sourceFor = useStableCallback(async (frameHeight: number) => {
		const [assets] = await Promise.all([loadAssets(), imagesLoad()]);
		return { assets, imageUrl: getImageUrl, frameHeight };
	});

	const reportFailure = useStableCallback((message = t('Background_effect_could_not_be_applied')) =>
		dispatchToastMessage({ type: 'error', message }),
	);

	const attempt = useRef(0);

	const apply = useStableCallback(async (effect: BackgroundEffect) => {
		if (!track) {
			selectBackgroundEffect(effect);
			setFailure(undefined);
			return;
		}
		const id = ++attempt.current;
		setApplying(effect);
		try {
			await applyEffect(track, effect, sourceFor);
			if (id === attempt.current) {
				selectBackgroundEffect(effect);
				setFailure(undefined);
			}
		} catch (err) {
			logEffectFailure(`the ${effect.kind} effect could not be applied`, err, track);
			if (id === attempt.current) {
				reportFailure();
			}
		} finally {
			if (id === attempt.current) {
				setApplying(undefined);
			}
		}
	});

	useEffect(() => {
		if (!track || !imagesLoaded || isSameEffect(running, wanted)) {
			return;
		}
		void apply(wanted);
		// Only for a new camera: a choice afterwards goes through `select`.
		// oxlint-disable-next-line react-hooks/exhaustive-deps
	}, [track, imagesLoaded]);

	useBlurFollowsFrameHeight(track);

	useEffectStallWatchdog(track, Boolean(onStalled && running.kind !== 'none' && !applying), async () => {
		setFailure('unconfirmed');
		reportFailure();
		await onStalled?.();
	});

	const presets = useMemo(
		(): BackgroundPreset[] =>
			(assets?.presets ?? []).map(({ id, url }) => ({ id, url, name: t(`Background_preset_${id.replace(/-/g, '_')}`) })),
		[assets, t],
	);

	const choices = useRef(0);

	const select = useStableCallback((effect: BackgroundEffect) => {
		choices.current += 1;
		if (applying || (isSameEffect(effect, shown) && !failed)) {
			return;
		}
		void apply(effect);
	});

	/** A picture that became ready while another effect was being put in place, with the count of choices it was added at. */
	const readyPicture = useRef<{ effect: BackgroundEffect; choice: number }>(undefined);

	/** Chooses a picture added at `choice`, right after whatever is being put in place: nothing under way waits for it. */
	const choosePicture = useStableCallback((effect: BackgroundEffect, choice: number) => {
		// A choice made while the picture was prepared stands.
		if (choices.current !== choice) {
			return;
		}
		if (applying) {
			readyPicture.current = { effect, choice };
			return;
		}
		select(effect);
	});

	useEffect(() => {
		const ready = readyPicture.current;
		if (applying || !ready) {
			return;
		}
		readyPicture.current = undefined;
		choosePicture(ready.effect, ready.choice);
	}, [applying, choosePicture]);

	const selection = useMemo(
		(): BackgroundEffectSelection => ({
			supported,
			effect: failed ? NO_BACKGROUND_EFFECT : shown,
			applying,
			presets,
			images,
			imageLimit,
			select,
			toggle: () => select(shown.kind === 'none' || failed ? (usableHistory.at(-1) ?? MEDIUM_BLUR) : NO_BACKGROUND_EFFECT),
			addImage: (file) => {
				// Adding a picture is a choice: of several still being prepared, the one added last is chosen.
				choices.current += 1;
				const choice = choices.current;
				addImage(file).then(
					(image) => choosePicture({ kind: 'image', id: image.id }, choice),
					(err: unknown) => {
						logEffectFailure(`the picture could not be used as a background (${file.type}, ${file.size} bytes)`, err);
						reportFailure(t('Background_image_could_not_be_used'));
					},
				);
			},
			removeImage: (id) => {
				const removed: BackgroundEffect = { kind: 'image', id };
				const fallback = usableHistory.filter((used) => !isSameEffect(used, removed)).at(-1) ?? NO_BACKGROUND_EFFECT;
				forgetBackgroundEffect(removed, fallback);
				if (track && isSameEffect(running, removed)) {
					void apply(fallback);
				}
				removeImage(id);
			},
		}),
		[
			supported,
			failed,
			shown,
			applying,
			presets,
			images,
			imageLimit,
			select,
			usableHistory,
			addImage,
			choosePicture,
			reportFailure,
			t,
			forgetBackgroundEffect,
			track,
			running,
			apply,
			removeImage,
		],
	);

	const processedTrack = useProcessedTrack(track);
	const processedStream = useMemo(() => processedTrack && new MediaStream([processedTrack]), [processedTrack]);
	// Read on every render: LiveKit replaces the stream of a track that restarts, but keeps the track.
	const selfViewStream = processedStream ?? track?.mediaStream;

	const reportStartFailure = useStableCallback(() => {
		setFailure('unconfirmed');
		reportFailure();
	});

	const confirmBareCamera = useStableCallback(() => setFailure('confirmed'));

	const holdChoicesWhile = useStableCallback(async (start: () => Promise<boolean>) => {
		setApplying(wanted);
		try {
			return await start();
		} finally {
			setApplying(undefined);
		}
	});

	return {
		selection,
		wanted,
		cameraNeedsEffect: wanted.kind !== 'none' || failure === 'unconfirmed',
		sourceFor,
		holdChoicesWhile,
		selfViewStream,
		reportStartFailure,
		bareCameraUnconfirmed: failure === 'unconfirmed',
		confirmBareCamera,
	};
};
