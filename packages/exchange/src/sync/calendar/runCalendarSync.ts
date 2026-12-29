import type { IUser } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';

import { isExchangeError } from '../../errors.js';
import { logger } from '../../logger.js';
import { getExchangeProvider, getCalendarSyncWindow, isServerSyncEnabled } from '../../registry.js';
import { forEachWithConcurrency } from '../forEachWithConcurrency.js';
import { MAILBOX_CONCURRENCY } from '../limits.js';
import { iterateMailboxCandidates } from '../resolveMailboxes.js';
import { acquireSyncLease } from '../syncLease.js';
import { createThrottledStreak } from '../throttledStreak.js';
import { applyDeferredSideEffects } from './applyDeferredSideEffects.js';
import { syncCalendarWindow } from './syncCalendarWindow.js';

export type CalendarSyncRunSummary = {
	mailboxes: number;
	skipped: number;
	upserted: number;
	modified: number;
	deleted: number;
	pruned: number;
	failed: number;
	aborted: boolean;
};

let running = false;

export const runCalendarSync = async (): Promise<CalendarSyncRunSummary> => {
	const summary = {
		mailboxes: 0,
		skipped: 0,
		upserted: 0,
		modified: 0,
		deleted: 0,
		pruned: 0,
		failed: 0,
		aborted: false,
	};

	if (running) {
		logger.warn({ msg: 'Skipping Exchange calendar sync run: the previous one is still in progress' });
		return summary;
	}

	const dirty = new Set<IUser['_id']>();

	running = true;

	try {
		if (!isServerSyncEnabled()) {
			return summary;
		}

		const provider = getExchangeProvider();
		const now = new Date();

		const candidates = iterateMailboxCandidates();
		const throttledTooOften = createThrottledStreak();

		await forEachWithConcurrency(candidates, MAILBOX_CONCURRENCY, async ({ uid, mailbox, utcOffset }) => {
			if (summary.aborted || !isServerSyncEnabled()) {
				return;
			}

			// One unmappable user must not end the run.
			if (!mailbox) {
				summary.skipped++;
				return;
			}

			// A run can take long, so a user listed at its start may be deleted before their turn comes.
			if (!(await Users.findOneById(uid, { projection: { _id: 1 } }))) {
				summary.skipped++;
				return;
			}

			const release = await acquireSyncLease('calendar', uid);

			if (!release) {
				summary.skipped++;
				return;
			}

			try {
				if (summary.aborted) {
					return;
				}

				summary.mailboxes++;

				const outcome = await syncCalendarWindow(provider, uid, mailbox, getCalendarSyncWindow(now, utcOffset));

				summary.upserted += outcome.upserted;
				summary.modified += outcome.modified;
				summary.deleted += outcome.deleted;
				summary.pruned += outcome.pruned;

				if (outcome.failed) {
					summary.failed++;
				}

				if (outcome.changed) {
					dirty.add(uid);
				}

				if (outcome.fatal || throttledTooOften(outcome.error)) {
					summary.aborted = true;

					await candidates.return(undefined);
				}
			} finally {
				await release();
			}
		});

		logger.info({ msg: 'Exchange calendar sync run finished', ...summary, provider: provider.id });

		return summary;
	} catch (err) {
		if (isExchangeError(err) && err.code === 'not-configured') {
			return summary;
		}

		throw err;
	} finally {
		running = false;

		// Has to run after a throw too, or the schedulers stay armed for an answer the collection no longer holds.
		await applyDeferredSideEffects(dirty);
	}
};
