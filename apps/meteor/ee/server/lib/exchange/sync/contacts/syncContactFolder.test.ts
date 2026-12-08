import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ExchangeError } from '@rocket.chat/exchange';
import type { ExchangeContact, ExchangeContactPhoto, ExchangeContactUpsert, IExchangeProvider, Page } from '@rocket.chat/exchange';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../../../../tests/mocks/utils/requireFresh';

const bulkUpsertImported = sinon.stub();
const deleteImportedByExternalIds = sinon.stub();
const deleteImportedOutsideSet = sinon.stub();
const findImportedByFolder = sinon.stub();
const findOneByUserIdAndFolder = sinon.stub();
const saveCursor = sinon.stub();
const setLastError = sinon.stub();
const clearCursor = sinon.stub();
const saveContactAvatar = sinon.stub();
const deleteContactAvatars = sinon.stub();
const deleteFolderContactAvatars = sinon.stub();
const settingsGet = sinon.stub<[string], unknown>();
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
		testConnection: sinon.stub(),
		listContacts: sinon.stub().callsFake(async () => queue.shift() ?? page([])),
		getContactPhotos: sinon.stub().callsFake(async function* () {
			yield* [];
		}),
	} as unknown as IExchangeProvider;
};

const photosOf = (provider: IExchangeProvider, photos: ExchangeContactPhoto[], failure?: Error): void => {
	(provider as any).getContactPhotos = sinon.stub().callsFake(async function* () {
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
	findImportedByFolder.returns({
		async *[Symbol.asyncIterator]() {
			yield* rows;
		},
	});
};

const importedExternalIds = (): string[] => (bulkUpsertImported.getCall(0).args[0] as { externalId: string }[]).map((c) => c.externalId);

const importedPhones = () => (bulkUpsertImported.getCall(0).args[0] as { phones: unknown[] }[])[0].phones;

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
		bulkUpsertImported.resetHistory();
		deleteImportedByExternalIds.resetHistory();
		deleteImportedOutsideSet.resetHistory();
		findImportedByFolder.resetHistory();
		findOneByUserIdAndFolder.resetHistory();
		saveCursor.resetHistory();
		setLastError.resetHistory();
		clearCursor.resetHistory();
		saveContactAvatar.resetHistory();
		deleteContactAvatars.resetHistory();
		deleteFolderContactAvatars.resetHistory();
		settingsGet.resetHistory();
		findOneByUserIdAndFolder.resolves(null);
		bulkUpsertImported.resolves({ matchedCount: 0, modifiedCount: 0, upsertedCount: 0 });
		deleteImportedByExternalIds.resolves({ deletedCount: 0 });
		deleteImportedOutsideSet.resolves({ deletedCount: 0 });
		saveCursor.resolves(undefined);
		setLastError.resolves(undefined);
		clearCursor.resolves(undefined);
		settingsGet.returns(false);
		storedContacts([]);
	});

	describe('reusing a stored cursor', () => {
		it('resumes from it when the mailbox and the provider are the ones that produced it', async () => {
			findOneByUserIdAndFolder.resolves(syncedState());
			const provider = providerReturning('graph', page([upsert('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			sinon.assert.calledWithExactly(provider.listContacts as sinon.SinonStub, MAILBOX, FOLDER, 'saved');
		});

		it('reads from scratch after a provider switch, whose ids and cursor mean nothing to the new one', async () => {
			findOneByUserIdAndFolder.resolves(syncedState({ provider: 'ews' }));
			const provider = providerReturning('graph', page([upsert('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			sinon.assert.calledWithExactly(provider.listContacts as sinon.SinonStub, MAILBOX, FOLDER, undefined);
		});

		it('reads from scratch when the mailbox behind the folder changed', async () => {
			findOneByUserIdAndFolder.resolves(syncedState({ mailbox: 'someone.else@corp.example' }));
			const provider = providerReturning('graph', page([upsert('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			sinon.assert.calledWithExactly(provider.listContacts as sinon.SinonStub, MAILBOX, FOLDER, undefined);
		});
	});

	describe('resolving upserts against removals', () => {
		it('lets a later upsert win over an earlier deletion of the same contact', async () => {
			const provider = providerReturning('ews', page([deletion('A')], { hasMore: true, cursor: 'c1' }), page([upsert('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(importedExternalIds()).to.deep.equal(['A']);
			expect(deleteImportedByExternalIds.called).to.be.false;
		});

		it('lets a later deletion win over an earlier upsert of the same contact', async () => {
			const provider = providerReturning('ews', page([upsert('A')], { hasMore: true, cursor: 'c1' }), page([deletion('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(importedExternalIds()).to.deep.equal([]);
			sinon.assert.calledWithExactly(deleteImportedByExternalIds, UID, FOLDER, ['A']);
		});
	});

	describe('deciding what may be pruned', () => {
		it('prunes against everything a read from scratch collected, which no single page can claim on its own', async () => {
			const provider = providerReturning('ews', page([upsert('A')], { hasMore: true, cursor: 'c1' }), page([upsert('B')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			sinon.assert.calledWithExactly(deleteImportedOutsideSet, UID, FOLDER, ['A', 'B']);
		});

		it('never prunes a delta resumed from a stored cursor, which carries changes rather than the folder', async () => {
			findOneByUserIdAndFolder.resolves(syncedState());
			const provider = providerReturning('graph', page([upsert('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(deleteImportedOutsideSet.called).to.be.false;
		});

		it('never prunes when a provider came up short, because the collection is missing contacts it still holds', async () => {
			const provider = providerReturning('ews', page([upsert('A')], { coverage: 'partial' }));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(deleteImportedOutsideSet.called).to.be.false;
		});

		it('drops the avatars of the pruned contacts first, since the contacts are what the photos are reached through', async () => {
			const provider = providerReturning('ews', page([upsert('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			sinon.assert.calledWithExactly(deleteFolderContactAvatars, UID, FOLDER, { notIn: ['A'] });
			expect(deleteFolderContactAvatars.getCall(0).calledBefore(deleteImportedOutsideSet.getCall(0))).to.be.true;
		});

		it('drops the avatars of the removed contacts before the contacts themselves', async () => {
			findOneByUserIdAndFolder.resolves(syncedState());
			const provider = providerReturning('graph', page([deletion('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			sinon.assert.calledWithExactly(deleteFolderContactAvatars, UID, FOLDER, { in: ['A'] });
			expect(deleteFolderContactAvatars.getCall(0).calledBefore(deleteImportedByExternalIds.getCall(0))).to.be.true;
		});
	});

	describe('mapping a contact for storage', () => {
		it('keys a national number off the configured region while keeping what Exchange sent', async () => {
			const provider = providerReturning('graph', page([upsert('A', { phones: [{ raw: '011 4321-1000', label: 'work' }] })]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(importedPhones()).to.deep.equal([{ raw: '011 4321-1000', e164: '+541143211000', label: 'work' }]);
		});

		it('carries a field Outlook cleared as undefined, which is what tells the upsert to remove it', async () => {
			const provider = providerReturning('graph', page([upsert('A', { givenName: 'Ada', surname: undefined })]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			const [imported] = bulkUpsertImported.getCall(0).args[0] as Record<string, unknown>[];

			expect(imported.givenName).to.equal('Ada');
			expect(imported).to.have.property('surname', undefined);
			expect(imported).to.have.property('companyName', undefined);
			expect(imported).to.have.property('officeLocation', undefined);
		});

		it('stamps each contact with the provider it came from', async () => {
			const provider = providerReturning('graph', page([upsert('A')]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(bulkUpsertImported.getCall(0).args[0][0]).to.have.property('syncProvider', 'graph');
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

				expect('favorite' in bulkUpsertImported.getCall(0).args[0][0]).to.equal(kept);
			});
		});

		it('leaves a number it cannot resolve without a e164 key, so it never matches the wrong contact', async () => {
			const provider = providerReturning('graph', page([upsert('A', { phones: [{ raw: 'ext. 204' }] })]));

			await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

			expect(importedPhones()).to.deep.equal([{ raw: 'ext. 204' }]);
		});
	});

	describe('gathering photos', () => {
		describe('with Exchange_Contacts_Sync_Avatars enabled', () => {
			beforeEach(() => {
				settingsGet.returns(true);
			});

			it('covers the whole folder the first time the setting is on, which a delta would never bring back', async () => {
				findOneByUserIdAndFolder.resolves(syncedState());
				storedContacts([{ _id: 'c1', externalId: 'A' }]);
				const provider = providerReturning('graph', page([]));

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				sinon.assert.calledWithExactly(findImportedByFolder, UID, FOLDER, undefined, sinon.match.defined);
				sinon.assert.calledWithExactly(provider.getContactPhotos as sinon.SinonStub, MAILBOX, FOLDER, ['A']);
			});

			it('asks only for what changed once the folder has been covered', async () => {
				findOneByUserIdAndFolder.resolves(syncedState({ avatarsSyncedAt: new Date() }));
				storedContacts([{ _id: 'c1', externalId: 'A' }]);
				const provider = providerReturning('graph', page([upsert('A')]));

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				sinon.assert.calledWithExactly(findImportedByFolder, UID, FOLDER, { in: ['A'] }, sinon.match.defined);
			});

			it('keeps the folder marked as covered, so the sweep does not come back on the next run', async () => {
				findOneByUserIdAndFolder.resolves(syncedState({ avatarsSyncedAt: new Date() }));
				storedContacts([{ _id: 'c1', externalId: 'A' }]);
				const provider = providerReturning('graph', page([upsert('A')]));

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				expect(saveCursor.getCall(0).args[5]).to.be.instanceOf(Date);
			});

			it('skips the pass entirely when nothing changed and the folder is already covered', async () => {
				findOneByUserIdAndFolder.resolves(syncedState({ avatarsSyncedAt: new Date() }));
				const provider = providerReturning('graph', page([]));

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				expect((provider.getContactPhotos as sinon.SinonStub).called).to.be.false;
			});

			it('stores the photo against the contact it belongs to', async () => {
				storedContacts([{ _id: 'c1', externalId: 'A' }]);
				const provider = providerReturning('graph', page([upsert('A')], { coverage: 'full' }));
				photosOf(provider, [photo('A')]);

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				sinon.assert.calledWithExactly(saveContactAvatar, UID, 'c1', photo('A'));
			});

			it('drops the avatar of a contact whose photo was taken down in Exchange', async () => {
				storedContacts([
					{ _id: 'c1', externalId: 'A' },
					{ _id: 'c2', externalId: 'B' },
				]);
				const provider = providerReturning('graph', page([upsert('A'), upsert('B')], { coverage: 'full' }));
				photosOf(provider, [photo('A')]);

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				sinon.assert.calledWithExactly(deleteContactAvatars, ['c2']);
			});

			it('drops the avatar of a contact whose photo was taken down, even when another photo could not be read', async () => {
				storedContacts([
					{ _id: 'c1', externalId: 'A' },
					{ _id: 'c2', externalId: 'B' },
				]);
				const provider = providerReturning('graph', page([upsert('A'), upsert('B')], { coverage: 'full' }));
				photosOf(provider, [{ kind: 'deleted', externalId: 'A' }], new Error('B could not be read'));

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				expect(deleteContactAvatars.args).to.deep.equal([[['c1']]]);
				expect(saveCursor.getCall(0).args[5]).to.be.undefined;
			});
		});

		describe('with Exchange_Contacts_Sync_Avatars disabled', () => {
			it('clears the photos it had gathered once the setting is turned off', async () => {
				findOneByUserIdAndFolder.resolves(syncedState({ avatarsSyncedAt: new Date() }));
				const provider = providerReturning('graph', page([]));

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				sinon.assert.calledWithExactly(deleteFolderContactAvatars, UID, FOLDER);
			});

			it('leaves the mailbox alone when the setting was never on', async () => {
				findOneByUserIdAndFolder.resolves(syncedState());
				storedContacts([{ _id: 'c1', externalId: 'A' }]);
				const provider = providerReturning('graph', page([upsert('A')]));

				await syncContactFolder(provider, UID, MAILBOX, FOLDER, REGION);

				expect((provider.getContactPhotos as sinon.SinonStub).called).to.be.false;
				expect(deleteFolderContactAvatars.called).to.be.false;
			});
		});
	});

	describe('when a read fails', () => {
		const failingProvider = (err: unknown): IExchangeProvider =>
			({
				id: 'graph',
				capabilities: { supportsWebhooks: false, syncsFavorites: false },
				testConnection: sinon.stub(),
				listContacts: sinon.stub().callsFake(async () => {
					throw err;
				}),
				getContactPhotos: sinon.stub(),
			}) as unknown as IExchangeProvider;

		it('discards a cursor the server no longer accepts, so the next run reads from scratch', async () => {
			findOneByUserIdAndFolder.resolves(syncedState());
			const outcome = await syncContactFolder(
				failingProvider(new ExchangeError('sync-state-invalid', 'stale token')),
				UID,
				MAILBOX,
				FOLDER,
				REGION,
			);

			sinon.assert.calledWithExactly(clearCursor, UID, FOLDER);
			expect(outcome.failed).to.equal(true);
		});

		it('reports a credential failure as fatal, since every other mailbox would fail the same way', async () => {
			const outcome = await syncContactFolder(
				failingProvider(new ExchangeError('authentication-failed', 'bad secret')),
				UID,
				MAILBOX,
				FOLDER,
				REGION,
			);

			expect(outcome).to.deep.include({ failed: true, fatal: true });
			expect(clearCursor.called).to.be.false;
		});

		it('leaves the stored cursor untouched, so a failed run never looks like a completed one', async () => {
			await syncContactFolder(failingProvider(new Error('socket hang up')), UID, MAILBOX, FOLDER, REGION);

			expect(saveCursor.called).to.be.false;
			sinon.assert.calledWithExactly(setLastError, UID, FOLDER, sinon.match('unknown'));
		});
	});
});
