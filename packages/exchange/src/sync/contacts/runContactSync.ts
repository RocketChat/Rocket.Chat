import { Settings } from '@rocket.chat/core-services';
import { ExchangeContactSyncState, Users } from '@rocket.chat/models';

import { isExchangeError } from '../../errors.js';
import { logger } from '../../logger.js';
import { getExchangeProvider, isServerSyncEnabled } from '../../registry.js';
import { forEachWithConcurrency } from '../forEachWithConcurrency.js';
import { MAILBOX_CONCURRENCY } from '../limits.js';
import { iterateMailboxCandidates } from '../resolveMailboxes.js';
import { acquireSyncLease } from '../syncLease.js';
import { createThrottledStreak } from '../throttledStreak.js';
import { syncUserContacts } from './syncUserContacts.js';

const DAY_MS = 24 * 60 * 60 * 1000;

const MIN_INTERVAL_DAYS = 1;

export type ContactSyncRunSummary = {
	mailboxes: number;
	skipped: number;
	notDue: number;
	folders: number;
	upserted: number;
	modified: number;
	deleted: number;
	pruned: number;
	failed: number;
	aborted: boolean;
};

let running = false;

export const runContactSync = async (): Promise<ContactSyncRunSummary> => {
	const summary: ContactSyncRunSummary = {
		mailboxes: 0,
		skipped: 0,
		notDue: 0,
		folders: 0,
		upserted: 0,
		modified: 0,
		deleted: 0,
		pruned: 0,
		failed: 0,
		aborted: false,
	};

	if (running) {
		logger.warn({ msg: 'Skipping Exchange contact sync run: the previous one is still in progress' });
		return summary;
	}

	running = true;

	try {
		if (!isServerSyncEnabled() || !(await Settings.get<boolean>('Exchange_Contacts_Sync_Enabled'))) {
			return summary;
		}

		const provider = getExchangeProvider();

		const defaultRegion = (await Settings.get<string>('Exchange_Contacts_Default_Region')) ?? '';

		const intervalDays = Math.max(
			Math.trunc(await Settings.get<number>('Exchange_Contacts_Sync_Interval_Days')) || MIN_INTERVAL_DAYS,
			MIN_INTERVAL_DAYS,
		);
		const dueSince = new Date(Date.now() - intervalDays * DAY_MS + DAY_MS / 2);

		const candidates = iterateMailboxCandidates();
		const throttledTooOften = createThrottledStreak();

		await forEachWithConcurrency(candidates, MAILBOX_CONCURRENCY, async ({ uid, mailbox }) => {
			if (summary.aborted) {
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

			if (await ExchangeContactSyncState.hasSyncedSince(uid, dueSince)) {
				summary.notDue++;
				return;
			}

			const release = await acquireSyncLease('contacts', uid);

			if (!release) {
				summary.skipped++;
				return;
			}

			try {
				if (summary.aborted) {
					return;
				}

				summary.mailboxes++;

				const outcome = await syncUserContacts(provider, uid, mailbox, defaultRegion);

				summary.folders += outcome.folders;
				summary.upserted += outcome.upserted;
				summary.modified += outcome.modified;
				summary.deleted += outcome.deleted;
				summary.pruned += outcome.pruned;
				summary.failed += outcome.failed;

				if (outcome.fatal || throttledTooOften(outcome.error)) {
					summary.aborted = true;

					await candidates.return(undefined);
				}
			} finally {
				await release();
			}
		});

		logger.info({ msg: 'Exchange contact sync run finished', ...summary, provider: provider.id });

		return summary;
	} catch (err) {
		if (isExchangeError(err) && err.code === 'not-configured') {
			return summary;
		}

		throw err;
	} finally {
		running = false;
	}
};
