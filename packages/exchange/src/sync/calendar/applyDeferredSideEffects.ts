import { Calendar } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';

import { logger } from '../../logger.js';
import { forEachWithConcurrency } from '../forEachWithConcurrency.js';
import { PRESENCE_REFRESH_CONCURRENCY } from '../limits.js';

export const applyDeferredSideEffects = async (dirty: Set<IUser['_id']>): Promise<void> => {
	await forEachWithConcurrency(dirty, PRESENCE_REFRESH_CONCURRENCY, async (uid) => {
		try {
			await Calendar.refreshBusyPresence(uid);
		} catch (err) {
			// One user's presence write must not cost the rest of the run theirs, nor the reschedule below.
			logger.error({ msg: 'Could not refresh calendar busy presence after the Exchange calendar sync', uid, err });
		}
	});

	if (!dirty.size) {
		return;
	}

	try {
		await Calendar.setupNextNotification();
		await Calendar.setupNextStatusChange();
	} catch (err) {
		logger.error({ msg: 'Could not reschedule calendar jobs after the Exchange calendar sync', err });
	}
};
