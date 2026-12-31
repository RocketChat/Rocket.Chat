import type { IUser } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';

import { ExchangeError } from '../../errors';
import { getExchangeProvider, getCalendarSyncWindow } from '../../registry';
import { resolveMailbox } from '../resolveMailboxes';
import { acquireSyncLease } from '../syncLease';
import { applyDeferredSideEffects } from './applyDeferredSideEffects';
import type { CalendarSyncOutcome } from './syncCalendarWindow';
import { syncCalendarWindow } from './syncCalendarWindow';

export const syncCalendarForUser = async (uid: IUser['_id']): Promise<CalendarSyncOutcome> => {
	const provider = getExchangeProvider();

	const user = await Users.findOneById<Pick<IUser, '_id' | 'emails' | 'utcOffset'>>(uid, {
		projection: { emails: 1, utcOffset: 1 },
	});

	const mailbox = user && resolveMailbox(user);

	if (!mailbox) {
		if (user) {
			throw new ExchangeError('email-not-verified', 'The user has no verified email address to use as a mailbox');
		}

		throw new ExchangeError('mailbox-not-found', 'No mailbox could be resolved for this user');
	}

	const release = await acquireSyncLease('calendar', uid);

	if (!release) {
		throw new ExchangeError('sync-in-progress', 'A calendar sync for this mailbox is already in progress');
	}

	let changed = false;

	try {
		const outcome = await syncCalendarWindow(provider, uid, mailbox, getCalendarSyncWindow(new Date(), user.utcOffset));

		changed = outcome.changed;

		if (outcome.failed) {
			throw outcome.error;
		}

		return outcome;
	} finally {
		await release();

		const dirty = new Set<IUser['_id']>(changed ? [uid] : []);
		await applyDeferredSideEffects(dirty);
	}
};
