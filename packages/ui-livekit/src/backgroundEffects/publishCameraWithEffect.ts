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
 * not make it out is stopped. Resolves `false` when the call was left first: the camera never reaches a later join.
 */
export const publishCameraWithEffect = async (
	room: Room,
	localParticipant: LocalParticipant,
	background: BackgroundEffectControl,
	deviceId: string | undefined,
): Promise<boolean> => {
	let left = false;
	const onLeft = () => {
		left = true;
	};
	room.on(RoomEvent.Disconnected, onLeft);
	try {
		// Outside the effect's start limit: the browser may first ask for permission.
		const track = await createLocalVideoTrack({ ...room.options.videoCaptureDefaults, ...(deviceId && { deviceId }) });
		try {
			await startEffect(track, background.wanted, background.sourceFor);
			if (!left) {
				const previous = localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack;
				if (previous) {
					await localParticipant.unpublishTrack(previous, true);
				}
				await localParticipant.publishTrack(track, { source: Track.Source.Camera });
			}
		} catch (err) {
			stopCamera(track);
			if (left) {
				return false;
			}
			throw err;
		}
		if (left) {
			stopCamera(track);
			return false;
		}
		return true;
	} finally {
		room.off(RoomEvent.Disconnected, onLeft);
	}
};
