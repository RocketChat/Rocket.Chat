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
	const leaving = new AbortController();
	const left = new Promise<undefined>((resolve) => {
		leaving.signal.addEventListener('abort', () => resolve(undefined));
	});
	const onLeft = () => leaving.abort();
	room.on(RoomEvent.Disconnected, onLeft);

	let track: LocalVideoTrack | undefined;
	try {
		// Outside the effect's start limit: the browser may first ask for permission.
		const opening = createLocalVideoTrack({ ...room.options.videoCaptureDefaults, ...(deviceId && { deviceId }) });
		track = await Promise.race([opening, left]);
		if (!track) {
			// Still opening when the call was left: stopped as soon as it has opened.
			opening.then(stopCamera, () => undefined);
			return false;
		}
		if (!leaving.signal.aborted) {
			await startEffect(track, background.wanted, background.sourceFor, leaving.signal);
		}
		const previous = !leaving.signal.aborted && localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack;
		if (previous) {
			await localParticipant.unpublishTrack(previous, true);
		}
		if (!leaving.signal.aborted) {
			await localParticipant.publishTrack(track, { source: Track.Source.Camera });
		}
	} catch (err) {
		if (track) {
			stopCamera(track);
		}
		if (leaving.signal.aborted) {
			return false;
		}
		throw err;
	} finally {
		room.off(RoomEvent.Disconnected, onLeft);
	}
	if (leaving.signal.aborted) {
		stopCamera(track);
		return false;
	}
	return true;
};
