import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ExchangeError } from '@rocket.chat/exchange';
import type { ExchangeContact, ExchangeContactPhoto, ExchangeContactUpsert, IExchangeProvider, Page } from '@rocket.chat/exchange';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'expect';
import { ModuleMocker } from 'jest-mock';

import { requireFresh } from '../../../../../../tests/mocks/utils/requireFresh';

const mocks = new ModuleMocker(globalThis);
const bulkUpsertImported = mocks.fn<(records: Record<string, unknown>[], ...rest: unknown[]) => Promise<unknown>>();
const deleteImportedByExternalIds = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const deleteImportedOutsideSet = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const findImportedByFolder = mocks.fn();
const findOneByUserIdAndFolder = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const saveCursor = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const setLastError = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const clearCursor = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const saveContactAvatar = mocks.fn();
const deleteContactAvatars = mocks.fn();
const deleteFolderContactAvatars = mocks.fn();
const settingsGet = mocks.fn<(key: string) => unknown>();
const UID = 'uid';
const MAILBOX = 'user@corp.example';
const FOLDER = 'default';
const REGION = 'AR';

const upsert = (externalId: string, over: Partial<ExchangeContactUpsert> = {}): ExchangeContactUpsert => ({
	kind: 'upsert',
	externalId,
	folderId: FOLDER,
	displayName: externalId,
	emails: [],
	phones: [],
	categories: [],
	...over,
});

const deletion = (externalId: string): ExchangeContact => ({ kind: 'deleted', externalId, folderId: FOLDER });

const page = (items: ExchangeContact[], over: Partial<Page<ExchangeContact>> = {}): Page<ExchangeContact> => ({
	items,
	hasMore: false,
	coverage: 'delta',
	...over,
});

const providerReturning = (id: 'graph' | 'ews', ...pages: Page<ExchangeContact>[]): IExchangeProvider => {
	const queue = [...pages];

	return {
		id,
		capabilities: { supportsWebhooks: false, syncsFavorites: id === 'ews' },
		testConnection: mocks.fn(),
		listContacts: mocks.fn(async () => queue.shift() ?? page([])),
		getContactPhotos: mocks.fn(async function* () {
			yield* [];
		}),
	} as unknown as IExchangeProvider;
};

const photosOf = (provider: IExchangeProvider, photos: ExchangeContactPhoto[], failure?: Error): void => {
	(provider as any).getContactPhotos = mocks.fn(async function* () {
		yield* photos;

		if (failure) {
			throw failure;
		}
	});
};

const photo = (externalId: string): ExchangeContactPhoto => ({
	kind: 'upsert',
	externalId,
	data: new Uint8Array([1, 2, 3]),
	contentType: 'image/jpeg',
});

const storedContacts = (rows: { _id: string; externalId: string }[]): void => {
	findImportedByFolder.mockReturnValue({
		async *[Symbol.asyncIterator]() {
			yield* rows;
		},
	});
};

const importedExternalIds = (): string[] => (bulkUpsertImported.mock.calls[0][0] as { externalId: string }[]).map((c) => c.externalId);

const importedPhones = () => (bulkUpsertImported.mock.calls[0][0] as { phones: unknown[] }[])[0].phones;

const syncedState = (over: Record<string, unknown> = {}) => ({
	cursor: 'saved',
	mailbox: MAILBOX,
	provider: 'graph',
	...over,
});

describe('syncContactFolder', () => {
	let syncContactFolder: (typeof import('./syncContactFolder'))['syncContactFolder'];

	before(() => {
		mockModel('Contacts', {
			bulkUpsertImported,
			deleteImportedByExternalIds,
			deleteImportedOutsideSet,
			findImportedByFolder,
		});
		mockModel('ExchangeContactSyncState', {
			findOneByUserIdAndFolder,
			saveCursor,
			setLastError,
			clearCursor,
		});
		mock.module('../../../../../../server/settings', { exports: { settings: { get: settingsGet } } });
		mock.module('./contactAvatars', {
			exports: {
				saveContactAvatar,
				deleteContactAvatars,
				deleteFolderContactAvatars,
			},
		});
		({ syncContactFolder } = requireFresh<typeof import('./syncContactFolder')>(require, './syncContactFolder'));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		mocks.clearAllMocks();
		findOneByUserIdAndFolder.mockResolvedValue(null);
		bulkUpsertImported.mockResolvedValue({ matchedCount: 0, modifiedCount: 0, upsertedCount: 0 });
		deleteImportedByExternalIds.mockResolvedValue({ deletedCount: 0 });
		deleteImportedOutsideSet.mockResolvedValue({ deletedCount: 0 });
		saveCursor.mockResolvedValue(undefined);
		setLastError.mockResolvedValue(undefined);
		clearCursor.mockResolvedValue(undefined);
		settingsGet.mockReturnValue(false);
		storedContacts([]);
	});

	describe('reusing a stored cursor', () => {
		it('resumes from it when the mailbox and the provider are the ones that produced it', async () => {
			findOneByUserIdAndFolder.mockResolvedValue(syncedState());
			const provider = providerReturning('graph', page([upsert('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(provider.listContacts).toHaveBeenCalledWith(MAILBOX, FOLDER, 'saved');
		});

		it('reads from scratch after a provider switch, whose ids and cursor mean nothing to the new one', async () => {
			findOneByUserIdAndFolder.mockResolvedValue(syncedState({ provider: 'ews' }));
			const provider = providerReturning('graph', page([upsert('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(provider.listContacts).toHaveBeenCalledWith(MAILBOX, FOLDER, undefined);
		});

		it('reads from scratch when the mailbox behind the folder changed', async () => {
			findOneByUserIdAndFolder.mockResolvedValue(syncedState({ mailbox: 'someone.else@corp.example' }));
			const provider = providerReturning('graph', page([upsert('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(provider.listContacts).toHaveBeenCalledWith(MAILBOX, FOLDER, undefined);
		});
	});

	describe('resolving upserts against removals', () => {
		it('lets a later upsert win over an earlier deletion of the same contact', async () => {
			const provider = providerReturning('ews', page([deletion('A')], { hasMore: true, cursor: 'c1' }), page([upsert('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(importedExternalIds()).toEqual(['A']);
			expect(deleteImportedByExternalIds).not.toHaveBeenCalled();
		});

		it('lets a later deletion win over an earlier upsert of the same contact', async () => {
			const provider = providerReturning('ews', page([upsert('A')], { hasMore: true, cursor: 'c1' }), page([deletion('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(importedExternalIds()).toEqual([]);
			expect(deleteImportedByExternalIds).toHaveBeenCalledWith(UID, FOLDER, ['A']);
		});
	});

	describe('deciding what may be pruned', () => {
		it('prunes against everything a read from scratch collected, which no single page can claim on its own', async () => {
			const provider = providerReturning('ews', page([upsert('A')], { hasMore: true, cursor: 'c1' }), page([upsert('B')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(deleteImportedOutsideSet).toHaveBeenCalledWith(UID, FOLDER, ['A', 'B']);
		});

		it('never prunes a delta resumed from a stored cursor, which carries changes rather than the folder', async () => {
			findOneByUserIdAndFolder.mockResolvedValue(syncedState());
			const provider = providerReturning('graph', page([upsert('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(deleteImportedOutsideSet).not.toHaveBeenCalled();
		});

		it('never prunes when a provider came up short, because the collection is missing contacts it still holds', async () => {
			const provider = providerReturning('ews', page([upsert('A')], { coverage: 'partial' }));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(deleteImportedOutsideSet).not.toHaveBeenCalled();
		});

		it('drops the avatars of the pruned contacts first, since the contacts are what the photos are reached through', async () => {
			const provider = providerReturning('ews', page([upsert('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(deleteFolderContactAvatars).toHaveBeenCalledWith(UID, FOLDER, { notIn: ['A'] });
			expect(deleteFolderContactAvatars.mock.invocationCallOrder[0]).toBeLessThan(deleteImportedOutsideSet.mock.invocationCallOrder[0]);
		});

		it('drops the avatars of the removed contacts before the contacts themselves', async () => {
			findOneByUserIdAndFolder.mockResolvedValue(syncedState());
			const provider = providerReturning('graph', page([deletion('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(deleteFolderContactAvatars).toHaveBeenCalledWith(UID, FOLDER, { in: ['A'] });
			expect(deleteFolderContactAvatars.mock.invocationCallOrder[0]).toBeLessThan(deleteImportedByExternalIds.mock.invocationCallOrder[0]);
		});
	});

	describe('mapping a contact for storage', () => {
		it('keys a national number off the configured region while keeping what Exchange sent', async () => {
			const provider = providerReturning('graph', page([upsert('A', { phones: [{ raw: '011 4321-1000', label: 'work' }] })]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(importedPhones()).toEqual([{ raw: '011 4321-1000', e164: '+541143211000', label: 'work' }]);
		});

		it('carries a field Outlook cleared as undefined, which is what tells the upsert to remove it', async () => {
			const provider = providerReturning('graph', page([upsert('A', { givenName: 'Ada', surname: undefined })]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			const [imported] = bulkUpsertImported.mock.calls[0][0] as Record<string, unknown>[];

			expect(imported.givenName).toBe('Ada');
			expect(imported).toHaveProperty('surname', undefined);
			expect(imported).toHaveProperty('companyName', undefined);
			expect(imported).toHaveProperty('officeLocation', undefined);
		});

		it('stamps each contact with the provider it came from', async () => {
			const provider = providerReturning('graph', page([upsert('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(bulkUpsertImported.mock.calls[0][0][0]).toHaveProperty('syncProvider', 'graph');
		});

		(
			[
				['ews', true],
				['graph', false],
			] as const
		).forEach(([id, kept]) => {
			it(`keeps the favorite from ${id} only when it reads it from Outlook, so a sync never clears one set here`, async () => {
				const provider = providerReturning(id, page([upsert('A', { favorite: true })]));

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				expect('favorite' in bulkUpsertImported.mock.calls[0][0][0]).toBe(kept);
			});
		});

		it('leaves a number it cannot resolve without a e164 key, so it never matches the wrong contact', async () => {
			const provider = providerReturning('graph', page([upsert('A', { phones: [{ raw: 'ext. 204' }] })]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(importedPhones()).toEqual([{ raw: 'ext. 204' }]);
		});
	});

	describe('gathering photos', () => {
		describe('with Exchange_Contacts_Sync_Avatars enabled', () => {
			beforeEach(() => {
				settingsGet.mockReturnValue(true);
			});

			it('covers the whole folder the first time the setting is on, which a delta would never bring back', async () => {
				findOneByUserIdAndFolder.mockResolvedValue(syncedState());
				storedContacts([{ _id: 'c1', externalId: 'A' }]);
				const provider = providerReturning('graph', page([]));

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				expect(findImportedByFolder).toHaveBeenCalledWith(UID, FOLDER, undefined, expect.anything());
				expect(provider.getContactPhotos).toHaveBeenCalledWith(MAILBOX, FOLDER, ['A']);
			});

			it('asks only for what changed once the folder has been covered', async () => {
				findOneByUserIdAndFolder.mockResolvedValue(syncedState({ avatarsSyncedAt: new Date() }));
				storedContacts([{ _id: 'c1', externalId: 'A' }]);
				const provider = providerReturning('graph', page([upsert('A')]));

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				expect(findImportedByFolder).toHaveBeenCalledWith(UID, FOLDER, { in: ['A'] }, expect.anything());
			});

			it('keeps the folder marked as covered, so the sweep does not come back on the next run', async () => {
				findOneByUserIdAndFolder.mockResolvedValue(syncedState({ avatarsSyncedAt: new Date() }));
				storedContacts([{ _id: 'c1', externalId: 'A' }]);
				const provider = providerReturning('graph', page([upsert('A')]));

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				expect(saveCursor.mock.calls[0][5]).toBeInstanceOf(Date);
			});

			it('skips the pass entirely when nothing changed and the folder is already covered', async () => {
				findOneByUserIdAndFolder.mockResolvedValue(syncedState({ avatarsSyncedAt: new Date() }));
				const provider = providerReturning('graph', page([]));

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				expect(provider.getContactPhotos).not.toHaveBeenCalled();
			});

			it('stores the photo against the contact it belongs to', async () => {
				storedContacts([{ _id: 'c1', externalId: 'A' }]);
				const provider = providerReturning('graph', page([upsert('A')], { coverage: 'full' }));
				photosOf(provider, [photo('A')]);

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				expect(saveContactAvatar).toHaveBeenCalledWith(UID, 'c1', photo('A'));
			});

			it('drops the avatar of a contact whose photo was taken down in Exchange', async () => {
				storedContacts([
					{ _id: 'c1', externalId: 'A' },
					{ _id: 'c2', externalId: 'B' },
				]);
				const provider = providerReturning('graph', page([upsert('A'), upsert('B')], { coverage: 'full' }));
				photosOf(provider, [photo('A')]);

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				expect(deleteContactAvatars).toHaveBeenCalledWith(['c2']);
			});

			it('drops the avatar of a contact whose photo was taken down, even when another photo could not be read', async () => {
				storedContacts([
					{ _id: 'c1', externalId: 'A' },
					{ _id: 'c2', externalId: 'B' },
				]);
				const provider = providerReturning('graph', page([upsert('A'), upsert('B')], { coverage: 'full' }));
				photosOf(provider, [{ kind: 'deleted', externalId: 'A' }], new Error('B could not be read'));

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				expect(deleteContactAvatars.mock.calls).toEqual([[['c1']]]);
				expect(saveCursor.mock.calls[0][5]).toBeUndefined();
			});
		});

		describe('with Exchange_Contacts_Sync_Avatars disabled', () => {
			it('clears the photos it had gathered once the setting is turned off', async () => {
				findOneByUserIdAndFolder.mockResolvedValue(syncedState({ avatarsSyncedAt: new Date() }));
				const provider = providerReturning('graph', page([]));

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				expect(deleteFolderContactAvatars).toHaveBeenCalledWith(UID, FOLDER);
			});

			it('leaves the mailbox alone when the setting was never on', async () => {
				findOneByUserIdAndFolder.mockResolvedValue(syncedState());
				storedContacts([{ _id: 'c1', externalId: 'A' }]);
				const provider = providerReturning('graph', page([upsert('A')]));

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				expect(provider.getContactPhotos).not.toHaveBeenCalled();
				expect(deleteFolderContactAvatars).not.toHaveBeenCalled();
			});
		});
	});

	describe('when a read fails', () => {
		const failingProvider = (err: unknown): IExchangeProvider =>
			({
				id: 'graph',
				capabilities: { supportsWebhooks: false, syncsFavorites: false },
				testConnection: mocks.fn(),
				listContacts: mocks.fn(async () => {
					throw err;
				}),
				getContactPhotos: mocks.fn(),
			}) as unknown as IExchangeProvider;

		it('discards a cursor the server no longer accepts, so the next run reads from scratch', async () => {
			findOneByUserIdAndFolder.mockResolvedValue(syncedState());
			const outcome = await syncContactFolder(
				failingProvider(new ExchangeError('sync-state-invalid', 'stale token')),
				UID,
				MAILBOX,
				FOLDER,
				REGION,
			);

			expect(clearCursor).toHaveBeenCalledWith(UID, FOLDER);
			expect(outcome.failed).toBe(true);
		});

		it('reports a credential failure as fatal, since every other mailbox would fail the same way', async () => {
			const outcome = await syncContactFolder(
				failingProvider(new ExchangeError('authentication-failed', 'bad secret')),
				UID,
				MAILBOX,
				FOLDER,
				REGION,
			);

			expect(outcome).toMatchObject({ failed: true, fatal: true });
			expect(clearCursor).not.toHaveBeenCalled();
		});

		it('leaves the stored cursor untouched, so a failed run never looks like a completed one', async () => {
			await syncContactFolder(failingProvider(new Error('socket hang up')), UID, MAILBOX, FOLDER, REGION);

			expect(saveCursor).not.toHaveBeenCalled();
			expect(setLastError).toHaveBeenCalledWith(UID, FOLDER, expect.stringContaining('unknown'));
		});
	});
});
