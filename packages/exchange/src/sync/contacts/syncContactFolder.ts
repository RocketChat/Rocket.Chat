import { Settings } from '@rocket.chat/core-services';
import type { IContact, IUser } from '@rocket.chat/core-typings';
import type { ImportedContact } from '@rocket.chat/model-typings';
import { Contacts, ExchangeContactSyncState } from '@rocket.chat/models';

import type { IExchangeProvider } from '../../definition/IExchangeProvider.js';
import type { ExchangeContactUpsert } from '../../definition/types.js';
import { FATAL_CODES, isExchangeError } from '../../errors.js';
import { logger } from '../../logger.js';
import { scrubForLog, scrubText } from '../../scrub.js';
import { deleteContactAvatars, deleteFolderContactAvatars, saveContactAvatar } from './contactAvatars.js';
import { normalizeE164 } from './normalizeE164.js';

const MAX_CONTACT_PAGES = 50;

export type ContactFolderSyncOutcome = {
	upserted: number;
	modified: number;
	deleted: number;
	pruned: number;
	failed: boolean;
	fatal: boolean;
	error?: unknown;
};

const EMPTY: ContactFolderSyncOutcome = { upserted: 0, modified: 0, deleted: 0, pruned: 0, failed: false, fatal: false };

const toContact = (
	uid: IUser['_id'],
	contact: ExchangeContactUpsert,
	defaultRegion: string,
	provider: IExchangeProvider,
): ImportedContact => ({
	uid,
	externalId: contact.externalId,
	folderId: contact.folderId,
	syncProvider: provider.id,
	displayName: contact.displayName,
	givenName: contact.givenName,
	surname: contact.surname,
	companyName: contact.companyName,
	officeLocation: contact.officeLocation,
	emails: contact.emails,
	categories: contact.categories,
	...(provider.capabilities.syncsFavorites && { favorite: contact.favorite }),
	phones: contact.phones.map(({ raw, label }) => {
		const e164 = normalizeE164(raw, defaultRegion);

		return { raw, ...(e164 && { e164 }), ...(label && { label }) };
	}),
});

type Collected = {
	upserts: Map<string, ExchangeContactUpsert>;
	removals: Set<string>;
	/** Present only when a provider handed over a complete read of the folder. */
	keepExternalIds?: string[];
	cursor?: string;
};

const collectPages = async (
	provider: IExchangeProvider,
	mailbox: string,
	folderId: string,
	startCursor: string | undefined,
): Promise<Collected> => {
	const upserts = new Map<string, ExchangeContactUpsert>();
	const removals = new Set<string>();
	let keepExternalIds: string[] | undefined;
	let cursor = startCursor;
	let pages = 0;
	let partial = false;

	for (;;) {
		const page = await provider.listContacts(mailbox, folderId, cursor);
		pages++;
		const pageUpserts: ExchangeContactUpsert[] = [];

		for (const item of page.items) {
			if (item.kind === 'deleted') {
				removals.add(item.externalId);
				upserts.delete(item.externalId);
				continue;
			}

			pageUpserts.push(item);
		}

		for (const item of pageUpserts) {
			removals.delete(item.externalId);
			upserts.set(item.externalId, item);
		}

		// Each complete page is an independent full read of the folder, so the newest one supersedes any earlier one
		if (page.coverage === 'full') {
			keepExternalIds = pageUpserts.map(({ externalId }) => externalId);
		}

		partial = partial || page.coverage === 'partial';
		cursor = page.cursor;

		if (!page.hasMore) {
			// Having reached the end of a read that started from scratch, what we hold is the whole folder
			const readEverything = !startCursor && !partial;

			return { upserts, removals, keepExternalIds: keepExternalIds ?? (readEverything ? [...upserts.keys()] : undefined), cursor };
		}

		if (!page.cursor || pages >= MAX_CONTACT_PAGES) {
			logger.warn({
				msg: 'Exchange contact folder read stopped before the provider was done',
				mailbox,
				folderId,
				pages,
				missingCursor: !page.cursor,
			});
			return { upserts, removals, keepExternalIds, cursor };
		}
	}
};

const syncAvatars = async (
	provider: IExchangeProvider,
	uid: IUser['_id'],
	mailbox: string,
	folderId: string,
	externalIds?: string[],
): Promise<void> => {
	const contactIds = new Map<string, string>();
	for await (const { _id, externalId } of Contacts.findImportedByFolder<Pick<IContact, '_id' | 'externalId'>>(
		uid,
		folderId,
		externalIds && { in: externalIds },
		{ projection: { _id: 1, externalId: 1 } },
	)) {
		if (externalId) {
			contactIds.set(externalId, _id);
		}
	}

	if (!contactIds.size) {
		return;
	}

	const withPhoto = new Set<string>();
	const removed: string[] = [];

	try {
		for await (const photo of provider.getContactPhotos(mailbox, folderId, [...contactIds.keys()])) {
			const contactId = contactIds.get(photo.externalId);

			if (!contactId) {
				continue;
			}

			if (photo.kind === 'deleted') {
				removed.push(contactId);
				continue;
			}

			await saveContactAvatar(uid, contactId, photo);
			withPhoto.add(photo.externalId);
		}
	} catch (err) {
		try {
			await deleteContactAvatars(removed);
		} catch (cleanupErr) {
			logger.warn({ msg: 'Could not drop the removed Exchange contact photos', uid, folderId, err: scrubForLog(cleanupErr) });
		}

		throw err;
	}

	const withoutPhoto = [...contactIds].filter(([externalId]) => !withPhoto.has(externalId)).map(([, contactId]) => contactId);

	await deleteContactAvatars(withoutPhoto);
};

export const syncContactFolder = async (
	provider: IExchangeProvider,
	uid: IUser['_id'],
	mailbox: string,
	folderId: string,
	defaultRegion: string,
): Promise<ContactFolderSyncOutcome> => {
	const identity = { mailbox, provider: provider.id };

	const state = await ExchangeContactSyncState.findOneByUserIdAndFolder(uid, folderId);

	const sameSource = state?.mailbox === mailbox && state?.provider === provider.id;
	const reusable = Boolean(state?.cursor) && sameSource;

	const syncAvatarsEnabled = await Settings.get<boolean>('Exchange_Contacts_Sync_Avatars');
	const fetchAvatars = syncAvatarsEnabled && !state?.avatarsSyncedAt;

	try {
		const { upserts, removals, keepExternalIds, cursor } = await collectPages(
			provider,
			mailbox,
			folderId,
			reusable ? state?.cursor : undefined,
		);
		const now = new Date();

		const imported = await Contacts.bulkUpsertImported(
			[...upserts.values()].map((contact) => toContact(uid, contact, defaultRegion, provider)),
			now,
		);

		let avatarsSynced = true;
		let throttled: unknown;

		if (syncAvatarsEnabled) {
			if (fetchAvatars || upserts.size) {
				try {
					await syncAvatars(provider, uid, mailbox, folderId, fetchAvatars ? undefined : [...upserts.keys()]);
				} catch (err) {
					avatarsSynced = false;
					if (isExchangeError(err) && err.code === 'mailbox-rate-limited') {
						throttled = err;
					}

					logger.warn({ msg: 'Could not read Exchange contact photos for a folder', uid, folderId, err: scrubForLog(err) });
				}
			}
		} else if (state?.avatarsSyncedAt) {
			// We delete avatars if the setting is disabled
			await deleteFolderContactAvatars(uid, folderId);
		}

		// Both run while the contacts are still there, which is what the photos are reached through.
		if (removals.size) {
			await deleteFolderContactAvatars(uid, folderId, { in: [...removals] });
		}

		if (keepExternalIds) {
			await deleteFolderContactAvatars(uid, folderId, { notIn: keepExternalIds });
		}

		const deleted = removals.size ? await Contacts.deleteImportedByExternalIds(uid, folderId, [...removals]) : undefined;

		// Only from a complete read, and only after the upserts landed.
		const pruned = keepExternalIds ? await Contacts.deleteImportedOutsideSet(uid, folderId, keepExternalIds) : undefined;

		await ExchangeContactSyncState.saveCursor(uid, folderId, identity, cursor, now, syncAvatarsEnabled && avatarsSynced ? now : undefined);

		return {
			upserted: imported.upsertedCount,
			modified: imported.modifiedCount,
			deleted: deleted?.deletedCount ?? 0,
			pruned: pruned?.deletedCount ?? 0,
			failed: throttled !== undefined,
			fatal: false,
			error: throttled,
		};
	} catch (err) {
		const code = isExchangeError(err) ? err.code : 'unknown';

		if (code === 'sync-state-invalid') {
			await ExchangeContactSyncState.clearCursor(uid, folderId);
		}

		await ExchangeContactSyncState.setLastError(uid, folderId, `${code}: ${scrubText(err instanceof Error ? err.message : String(err))}`);

		logger.warn({ msg: 'Exchange contact folder sync failed', uid, folderId, code, err: scrubForLog(err) });

		return { ...EMPTY, failed: true, fatal: FATAL_CODES.has(code), error: err };
	}
};
