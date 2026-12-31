import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { CameraWithoutEffectModal, isSameEffect } from '@rocket.chat/ui-conference/window';
import { useSetModal } from '@rocket.chat/ui-contexts';
import type { LocalParticipant, LocalVideoTrack, Room } from 'livekit-client';
import { useEffect, useState } from 'react';

import { logEffectFailure } from './backgroundEffects/effectDiagnostics.js';
import { processorOf } from './backgroundEffects/effectProcessor.js';
import { publishCameraWithEffect } from './backgroundEffects/publishCameraWithEffect.js';
import type { BackgroundEffectControl } from './backgroundEffects/useBackgroundEffect.js';
import type { useArrivalHoldBack } from './useArrivalHoldBack.js';

type UseCameraToggleOptions = {
	room: Room;
	localParticipant: LocalParticipant;
	cameraTrack?: LocalVideoTrack;
	camEnabled: boolean;
	connected: boolean;
	deviceId?: string;
	background: BackgroundEffectControl;
	arrival: ReturnType<typeof useArrivalHoldBack>;
	/** The camera was turned on or off. */
	onToggled: (cam: boolean) => void;
	onError: (error: unknown) => void;
};

/** Turns the camera on and off without ever sending the room while a background effect is wanted. */
export const useCameraToggle = ({
	room,
	localParticipant,
	cameraTrack,
	camEnabled,
	connected,
	deviceId,
	background,
	arrival,
	onToggled,
	onError,
}: UseCameraToggleOptions) => {
	const setModal = useSetModal();
	const [cameraStarting, setCameraStarting] = useState(false);

	const setCameraEnabled = (enabled: boolean) => {
		localParticipant.setCameraEnabled(enabled).then(() => onToggled(enabled), onError);
	};

	const startWithEffect = useStableCallback(async () => {
		if (cameraStarting) {
			return;
		}
		if (background.wanted.kind === 'none') {
			// The effect chosen cannot run here: the camera stays off until the participant agrees to go without it.
			background.reportStartFailure();
			return;
		}
		setCameraStarting(true);
		try {
			if (await background.holdChoicesWhile(() => publishCameraWithEffect(room, localParticipant, background, deviceId))) {
				arrival.markPublished();
				onToggled(true);
			}
		} catch (err) {
			logEffectFailure(`the camera could not start with its ${background.wanted.kind} effect`, err);
			background.reportStartFailure();
		} finally {
			setCameraStarting(false);
		}
	});

	const { takeHeldBackCamera } = arrival;
	useEffect(() => {
		// Waits out a start from an earlier join, which ends without publishing.
		if (connected && !camEnabled && !cameraStarting && takeHeldBackCamera()) {
			void startWithEffect();
		}
	}, [connected, camEnabled, cameraStarting, takeHeldBackCamera, startWithEffect]);

	const turnOn = () => {
		if (background.wanted.kind !== 'none') {
			const processor = processorOf(cameraTrack);
			// A processor that has produced frames already keeps the reopened camera processed.
			if (processor?.framed && isSameEffect(processor.effect, background.wanted)) {
				setCameraEnabled(true);
				return;
			}
			void startWithEffect();
			return;
		}
		if (!background.bareCameraUnconfirmed) {
			setCameraEnabled(true);
			return;
		}
		setModal(
			<CameraWithoutEffectModal
				onConfirm={() => {
					setModal(null);
					background.confirmBareCamera();
					setCameraEnabled(true);
				}}
				onCancel={() => setModal(null)}
			/>,
		);
	};

	const toggleCamera = useStableCallback(() => {
		if (cameraStarting) {
			return;
		}
		if (camEnabled) {
			setCameraEnabled(false);
			return;
		}
		turnOn();
	});

	return { cameraStarting, toggleCamera };
};
