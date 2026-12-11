import { startScreenShare } from './screenShare.js';

const track = () => ({ stop: jest.fn() });

const participantWith = (tracks: ReturnType<typeof track>[]) => ({
	createScreenTracks: jest.fn().mockResolvedValue(tracks),
	publishTrack: jest.fn().mockResolvedValue(undefined),
	unpublishTrack: jest.fn().mockResolvedValue(undefined),
});

const start = (participant: ReturnType<typeof participantWith>) =>
	startScreenShare(participant as unknown as Parameters<typeof startScreenShare>[0]);

it('asks the picker for the audio of the screen and publishes what it lets through', async () => {
	const [video, audio] = [track(), track()];
	const participant = participantWith([video, audio]);

	await start(participant);

	expect(participant.createScreenTracks).toHaveBeenCalledWith({ audio: true });
	expect(participant.publishTrack.mock.calls).toEqual([[video], [audio]]);
	expect(participant.unpublishTrack).not.toHaveBeenCalled();
	expect(video.stop).not.toHaveBeenCalled();
});

// A screen left published after its capture stopped reads as a share that is still on.
it('withdraws the whole share when part of it cannot be published', async () => {
	const [video, audio] = [track(), track()];
	const participant = participantWith([video, audio]);
	const refused = new Error('could not publish screen audio');
	participant.publishTrack.mockResolvedValueOnce(undefined).mockRejectedValueOnce(refused);

	await expect(start(participant)).rejects.toBe(refused);

	expect(participant.unpublishTrack.mock.calls).toEqual([[video], [audio]]);
	expect(video.stop).toHaveBeenCalled();
	expect(audio.stop).toHaveBeenCalled();
});

it('publishes nothing when the reader dismisses the picker', async () => {
	const participant = participantWith([]);
	const dismissed = Object.assign(new Error('dismissed'), { name: 'NotAllowedError' });
	participant.createScreenTracks.mockRejectedValueOnce(dismissed);

	await expect(start(participant)).rejects.toBe(dismissed);

	expect(participant.publishTrack).not.toHaveBeenCalled();
});

it('opens one picker however many times it is asked while that one is open', async () => {
	const participant = participantWith([track()]);

	await Promise.all([start(participant), start(participant)]);

	expect(participant.createScreenTracks).toHaveBeenCalledTimes(1);

	await start(participant);
	expect(participant.createScreenTracks).toHaveBeenCalledTimes(2);
});
