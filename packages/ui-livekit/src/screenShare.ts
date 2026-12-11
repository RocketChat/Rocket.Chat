import type { LocalParticipant } from 'livekit-client';

type ScreenSharer = Pick<LocalParticipant, 'createScreenTracks' | 'publishTrack' | 'unpublishTrack'>;

const starting = new WeakMap<ScreenSharer, Promise<void>>();

const publishScreen = async (participant: ScreenSharer) => {
	const tracks = await participant.createScreenTracks({ audio: true });
	const published = await Promise.allSettled(tracks.map((track) => participant.publishTrack(track)));
	const failure = published.find((result) => result.status === 'rejected');
	if (!failure) {
		return;
	}

	await Promise.allSettled(tracks.map((track) => participant.unpublishTrack(track)));
	tracks.forEach((track) => track.stop());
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
		return underWay;
	}

	const start = publishScreen(participant).finally(() => starting.delete(participant));
	starting.set(participant, start);
	return start;
};

/** Stops sharing the screen and its audio. A start still under way is let finish first, so none of it is published after the stop. */
export const stopScreenShare = async (participant: ScreenSharer & Pick<LocalParticipant, 'setScreenShareEnabled'>): Promise<void> => {
	await starting.get(participant)?.catch(() => undefined);
	await participant.setScreenShareEnabled(false);
};
