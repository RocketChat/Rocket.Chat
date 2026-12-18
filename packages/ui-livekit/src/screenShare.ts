import type { LocalParticipant, LocalTrack } from 'livekit-client';

type ScreenSharer = Pick<LocalParticipant, 'createScreenTracks' | 'publishTrack' | 'unpublishTrack'>;

/** A start under way: what it has captured so far, and when it is over. */
type Start = { tracks: LocalTrack[]; done: Promise<void> };

const starting = new WeakMap<ScreenSharer, Start>();

const withdraw = async (participant: ScreenSharer, tracks: LocalTrack[]) => {
	tracks.forEach((track) => track.stop());
	await Promise.allSettled(tracks.map((track) => participant.unpublishTrack(track)));
};

const publishScreen = async (participant: ScreenSharer, start: Start) => {
	start.tracks = await participant.createScreenTracks({ audio: true });
	const published = await Promise.allSettled(start.tracks.map((track) => participant.publishTrack(track)));
	const failure = published.find((result) => result.status === 'rejected');
	if (!failure) {
		return;
	}

	await withdraw(participant, start.tracks);
	throw failure.reason;
};

/**
 * Starts sharing the screen, with its audio when the browser's picker lets it through. A share is whole or absent:
 * when part of it cannot be published, what was published is withdrawn and the capture is stopped.
 *
 * Asked again while the picker is still open, it answers with the start already under way instead of opening another.
 */
export const startScreenShare = (participant: ScreenSharer): Promise<void> => {
	const underWay = starting.get(participant);
	if (underWay) {
		return underWay.done;
	}

	const start: Start = { tracks: [], done: Promise.resolve() };
	start.done = publishScreen(participant, start).finally(() => starting.delete(participant));
	starting.set(participant, start);
	return start.done;
};

/**
 * Stops sharing the screen and its audio. During a start still under way the capture ends at once, and what that
 * start publishes is withdrawn when it finishes, so none of it outlives the stop. Only that start's own tracks are
 * withdrawn: a share started while they are on their way out is left alone.
 */
export const stopScreenShare = async (participant: ScreenSharer & Pick<LocalParticipant, 'setScreenShareEnabled'>): Promise<void> => {
	const start = starting.get(participant);
	if (start) {
		start.tracks.forEach((track) => track.stop());
		await start.done.catch(() => undefined);
		await withdraw(participant, start.tracks);
		return;
	}
	await participant.setScreenShareEnabled(false);
};
