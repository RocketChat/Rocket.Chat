import type { LocalParticipant, LocalVideoTrack, Room } from 'livekit-client';
import { RoomEvent, Track, createLocalVideoTrack } from 'livekit-client';

import { forgetProcessor, startEffect } from './effectProcessor.js';
import type { BackgroundEffectControl } from './useBackgroundEffect.js';

const stopCamera = (track: LocalVideoTrack) => {
	forgetProcessor(track);
	track.stop();
};

/**
 * Publishes the camera only after its effect has produced a frame, so nobody receives an unprocessed one. A muted
 * camera is replaced rather than unmuted, since a fresh processor's first frame would go out bare. A camera that does
 * not make it out is stopped. Resolves `false` as soon as the call is left: the camera never reaches a later join.
 */
export const publishCameraWithEffect = async (
	room: Room,
	localParticipant: LocalParticipant,
	background: BackgroundEffectControl,
	deviceId: string | undefined,
): Promise<boolean> => {
	let left = false;
	let onLeft = () => undefined;
	const leaving = new Promise<void>((resolve) => {
		onLeft = () => {
			left = true;
			resolve();
		};
	});
	room.on(RoomEvent.Disconnected, onLeft);

	let track: LocalVideoTrack | undefined;
	try {
		// Outside the effect's start limit: the browser may first ask for permission.
		track = await createLocalVideoTrack({ ...room.options.videoCaptureDefaults, ...(deviceId && { deviceId }) });
		if (!left) {
			const started = startEffect(track, background.wanted, background.sourceFor);
			// A start the call was left during ends on its own, with its camera already stopped.
			started.catch(() => undefined);
			await Promise.race([started, leaving]);
		}
		const previous = !left && localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack;
		if (previous) {
			await localParticipant.unpublishTrack(previous, true);
		}
		if (!left) {
			await localParticipant.publishTrack(track, { source: Track.Source.Camera });
		}
	} catch (err) {
		if (track) {
			stopCamera(track);
		}
		if (left) {
			return false;
		}
		throw err;
	} finally {
		room.off(RoomEvent.Disconnected, onLeft);
	}
	if (left) {
		stopCamera(track);
		return false;
	}
	return true;
};
