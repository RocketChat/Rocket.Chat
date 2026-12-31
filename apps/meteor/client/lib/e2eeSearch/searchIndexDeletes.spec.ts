import type { IMessage } from '@rocket.chat/core-typings';

import { createFakeSearchIndexBackend } from '../../../tests/mocks/client/fakeSearchIndexBackend';
import { applyDeleteMessageBulkToSearchIndex } from './searchIndexDeletes';
import { createSearchIndexWriter } from './searchIndexWriter';
import type { SearchIndexWriter } from './searchIndexWriter';
import { toSearchDoc } from './toSearchDoc';

const createWriter = () =>
	({
		index: jest.fn(),
		remove: jest.fn<Promise<void>, Parameters<SearchIndexWriter['remove']>>(async () => undefined),
		flush: jest.fn<Promise<void>, []>(async () => undefined),
		dispose: jest.fn(),
		bindToOpenIndex: jest.fn(),
		subscribe: jest.fn(),
		getVersion: jest.fn(),
	}) as jest.Mocked<SearchIndexWriter>;

const decrypted = (id: string): IMessage =>
	({
		_id: id,
		rid: 'room1',
		t: 'e2e',
		e2e: 'done',
		msg: 'text that stays',
		u: { _id: 'u1', username: 'alice' },
		ts: new Date('2026-10-26T12:00:00Z'),
		_updatedAt: new Date('2026-10-26T12:00:00Z'),
	}) as IMessage;

describe('applyDeleteMessageBulkToSearchIndex', () => {
	it('removes each deleted message (prune, retention)', async () => {
		const writer = createWriter();

		await applyDeleteMessageBulkToSearchIndex({ rid: 'room1', ids: ['m1', 'm2'] }, { writer, findMessage: () => undefined });

		expect(writer.remove).toHaveBeenCalledWith(['m1', 'm2'], { throwOnError: true });
	});

	it('removes the messages that show a deleted status (moderation)', async () => {
		const writer = createWriter();

		await applyDeleteMessageBulkToSearchIndex(
			{ rid: 'room1', ids: ['m1'], showDeletedStatus: true },
			{ writer, findMessage: () => decrypted('m1') },
		);

		expect(writer.remove).toHaveBeenCalledWith(['m1'], { throwOnError: true });
		expect(writer.index).not.toHaveBeenCalled();
	});

	it('indexes again a loaded message whose files were pruned, so the file names leave the index', async () => {
		const writer = createWriter();
		const loaded = decrypted('m1');

		await applyDeleteMessageBulkToSearchIndex(
			{ rid: 'room1', ids: ['m1', 'not-loaded'], filesOnly: true },
			{ writer, findMessage: (id) => (id === 'm1' ? loaded : undefined) },
		);

		expect(writer.index).toHaveBeenCalledWith(loaded);
		expect(writer.remove).toHaveBeenCalledWith(['m1', 'not-loaded'], { deleted: false, throwOnError: true });
	});

	it('removes the old document of a message older than the depth limit whose files were pruned', async () => {
		const DAY = 24 * 60 * 60 * 1000;
		const backend = createFakeSearchIndexBackend();
		await backend.open({ userId: 'u1' });
		const writer = createSearchIndexWriter({
			getBackend: () => backend,
			getMaxAgeMs: () => DAY,
			now: () => Date.parse('2026-11-26T12:00:00Z'),
		});
		const withFile = { ...decrypted('m1'), msg: 'text that stays invoice' } as IMessage;
		const oldDoc = toSearchDoc(withFile);
		if (!oldDoc) throw new Error('the message must have a search document');
		await backend.upsert([oldDoc]);

		await applyDeleteMessageBulkToSearchIndex(
			{ rid: 'room1', ids: ['m1'], filesOnly: true },
			{ writer, findMessage: () => decrypted('m1') },
		);
		await writer.flush();

		expect(await backend.search({ text: 'invoice' })).toEqual([]);

		// The message is not marked deleted: the crawler can still index it.
		writer.bindToOpenIndex({ depthChecked: true })(decrypted('m1'));
		await writer.flush();
		expect((await backend.search({ text: 'stays' })).map(({ id }) => id)).toEqual(['m1']);
	});

	it('rejects when the index did not remove the document of a message whose files were pruned, so the room is caught up again', async () => {
		const backend = createFakeSearchIndexBackend();
		await backend.open({ userId: 'u1' });
		jest.spyOn(backend, 'remove').mockRejectedValue(new Error('index busy'));
		const writer = createSearchIndexWriter({ getBackend: () => backend });

		await expect(
			applyDeleteMessageBulkToSearchIndex({ rid: 'room1', ids: ['m1'], filesOnly: true }, { writer, findMessage: () => undefined }),
		).rejects.toThrow('index busy');
	});

	it('removes a loaded message that has no text left after its files were pruned', async () => {
		const writer = createWriter();
		const fileOnly = { ...decrypted('m1'), msg: '', attachments: [], files: [] } as IMessage;

		await applyDeleteMessageBulkToSearchIndex({ rid: 'room1', ids: ['m1'], filesOnly: true }, { writer, findMessage: () => fileOnly });

		expect(writer.index).not.toHaveBeenCalled();
		expect(writer.remove).toHaveBeenCalledWith(['m1'], { deleted: false, throwOnError: true });
	});

	it('does nothing for an event with no message ids', async () => {
		const writer = createWriter();

		await applyDeleteMessageBulkToSearchIndex({ rid: 'room1' }, { writer, findMessage: () => undefined });

		expect(writer.remove).not.toHaveBeenCalled();
		expect(writer.index).not.toHaveBeenCalled();
	});
});
