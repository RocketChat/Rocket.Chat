import { VideoConf } from '@rocket.chat/core-services';
import type { VideoConference } from '@rocket.chat/core-typings';
import { VideoConferenceStatus } from '@rocket.chat/core-typings';
import { cronJobs } from '@rocket.chat/cron';
import { VideoConference as VideoConferenceModel } from '@rocket.chat/models';

import { isPresenceSweepDue } from '../../lib/videoConference/presence';
import { settings } from '../settings';

export const DEFAULT_VIDEO_CONFERENCE_TTL_HOURS = 24;
const HOUR_IN_MS = 60 * 60 * 1000;

export function getVideoConferenceTtlMs(): number | undefined {
	const configuredHours = settings.get<number>('VideoConf_Call_Expiration_Hours');
	if (configuredHours === 0) {
		return undefined;
	}

	const hours =
		typeof configuredHours === 'number' && Number.isFinite(configuredHours) && configuredHours > 0
			? configuredHours
			: DEFAULT_VIDEO_CONFERENCE_TTL_HOURS;

	return hours * HOUR_IN_MS;
}

export async function runVideoConferences(now = new Date()): Promise<void> {
	const ttlMs = getVideoConferenceTtlMs();
	if (ttlMs === undefined) {
		return;
	}

	const minimum = new Date(now.valueOf() - ttlMs);
	if (!Number.isFinite(minimum.getTime())) {
		return;
	}

	const calls = await (
		await VideoConferenceModel.findAllLongRunning(minimum)
	)
		.map(({ _id: callId }: Pick<VideoConference, '_id'>) => callId)
		.toArray();

	await Promise.all(calls.map((callId) => VideoConf.setStatus(callId, VideoConferenceStatus.EXPIRED)));
}

/**
 * Treats everyone whose call window has stopped renewing its lease as having left, and every member of another server
 * whose membership ran out, then ends the federated conferences everyone has left.
 */
async function runPresenceSweep(readyForMs: number): Promise<void> {
	// Measured from registration rather than process launch: a slow boot can eat the whole lease before any
	// client has had a chance to heartbeat.
	if (!isPresenceSweepDue(readyForMs)) {
		return;
	}

	await VideoConf.expirePresenceLeases();
	await VideoConf.expireFederatedMemberships();
	await VideoConf.endAbandonedFederatedCalls();
}

export async function videoConferencesCron(): Promise<void> {
	void runVideoConferences();

	await cronJobs.add('VideoConferences', '0 */3 * * *', async () => runVideoConferences());

	// Monotonic, not the wall clock: a clock correction must not be able to age the process past the grace
	// period in an instant, or hold it under one forever.
	const registeredAt = performance.now();
	return cronJobs.add('VideoConferencePresence', '* * * * *', async () => runPresenceSweep(performance.now() - registeredAt));
}
