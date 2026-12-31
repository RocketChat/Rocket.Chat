import type { IMessage } from '@rocket.chat/core-typings';
import type { E2EESearchDoc, E2EESearchRoomState, ISearchIndexBackend } from '@rocket.chat/desktop-api';

import { createSearchIndexWriter } from './searchIndexWriter';
import { MAX_SEARCH_DOC_BODY_LENGTH } from './toSearchDoc';

const methods = ['open', 'upsert', 'remove', 'removeRoom', 'search', 'getRoomState', 'setRoomState', 'stats', 'wipe'] as const;

const createBackend = () =>
	Object.fromEntries(methods.map((method) => [method, jest.fn(async () => undefined)])) as unknown as jest.Mocked<ISearchIndexBackend>;

const message = (id: string, overrides: Partial<IMessage> = {}): IMessage =>
	({
		_id: id,
		rid: 'room1',
		t: 'e2e',
		e2e: 'done',
		msg: `secret words ${id}`,
		u: { _id: 'u1', username: 'alice' },
		ts: new Date('2026-10-26T12:00:00Z'),
		_updatedAt: new Date('2026-10-26T12:00:00Z'),
		...overrides,
	}) as IMessage;

const DELAY = 500;

describe('createSearchIndexWriter', () => {
	beforeEach(() => {
		jest.useFakeTimers();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('sends the decrypted messages of one delay window in one upsert call', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		writer.index(message('m1'));
		writer.index(message('m2'));
		expect(backend.upsert).not.toHaveBeenCalled();

		await jest.advanceTimersByTimeAsync(DELAY);

		expect(backend.upsert).toHaveBeenCalledTimes(1);
		expect(backend.upsert.mock.calls[0][0].map((doc) => doc.id)).toEqual(['m1', 'm2']);
		expect(backend.upsert.mock.calls[0][0][0]).toMatchObject({ rid: 'room1', uid: 'u1', body: 'secret words m1' });
	});

	it('drops a message of a room that the user left, also when its decrypt ends after the leave (a quote or a late live message)', async () => {
		const backend = createBackend();
		const subscribed = new Set(['room1', 'room2']);
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY, isRoomSubscribed: (rid) => subscribed.has(rid) });

		subscribed.delete('room2');
		writer.index(message('m1'));
		writer.index(message('quoted', { rid: 'room2' }));
		await jest.advanceTimersByTimeAsync(DELAY);

		expect(backend.upsert).toHaveBeenCalledTimes(1);
		expect(backend.upsert.mock.calls[0][0].map((doc) => [doc.id, doc.rid])).toEqual([['m1', 'room1']]);
	});

	describe('depth limit', () => {
		const NOW = Date.parse('2026-10-26T12:00:00Z');
		const DAY = 24 * 60 * 60 * 1000;
		const sentAt = (id: string, ts: number) => message(id, { ts: new Date(ts) });

		it('does not index a message sent before the depth limit, which the live client loads on a scroll back', async () => {
			const backend = createBackend();
			const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY, getMaxAgeMs: () => 30 * DAY, now: () => NOW });

			writer.index(sentAt('old', NOW - 31 * DAY));
			writer.bindToOpenIndex()(sentAt('old-bound', NOW - 31 * DAY));
			writer.index(sentAt('recent', NOW - 29 * DAY));
			await writer.flush();

			expect(backend.upsert.mock.calls.flatMap(([docs]) => docs.map((doc) => doc.id))).toEqual(['recent']);
		});

		it('with a depth of 0, indexes only the messages sent after the index opened', async () => {
			const backend = createBackend();
			const writer = createSearchIndexWriter({
				getBackend: () => backend,
				delayMs: DELAY,
				getMaxAgeMs: () => 0,
				getOpenedAt: () => NOW - 60_000,
				now: () => NOW,
			});

			writer.index(sentAt('before-open', NOW - 61_000));
			writer.index(sentAt('live', NOW - 1000));
			await writer.flush();

			expect(backend.upsert.mock.calls.flatMap(([docs]) => docs.map((doc) => doc.id))).toEqual(['live']);
		});

		it('with a depth of 0, indexes an edit made after the index opened of a message sent before, and skips an older edit', async () => {
			const backend = createBackend();
			const writer = createSearchIndexWriter({
				getBackend: () => backend,
				delayMs: DELAY,
				getMaxAgeMs: () => 0,
				getOpenedAt: () => NOW - 60_000,
				now: () => NOW,
			});
			const edited = (id: string, editedAt: number) =>
				message(id, {
					ts: new Date(NOW - DAY),
					editedAt: new Date(editedAt),
					editedBy: { _id: 'u1', username: 'alice' },
				} as Partial<IMessage>);

			writer.index(edited('edited-after-open', NOW - 1000));
			writer.index(edited('edited-before-open', NOW - 61_000));
			await writer.flush();

			expect(backend.upsert.mock.calls.flatMap(([docs]) => docs.map((doc) => doc.id))).toEqual(['edited-after-open']);
		});

		it('indexes an old message that the crawler decrypts, because the crawler applies its own limit', async () => {
			const backend = createBackend();
			const writer = createSearchIndexWriter({
				getBackend: () => backend,
				delayMs: DELAY,
				getMaxAgeMs: () => 0,
				getOpenedAt: () => NOW,
				now: () => NOW,
			});

			writer.bindToOpenIndex({ depthChecked: true })(sentAt('caught-up', NOW - DAY));
			await writer.flush();

			expect(backend.upsert.mock.calls.flatMap(([docs]) => docs.map((doc) => doc.id))).toEqual(['caught-up']);
		});
	});

	it('sends nothing for a message that is not a decrypted E2EE message', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		writer.index(message('plain', { t: undefined }));
		writer.index(message('pending', { e2e: 'pending' }));
		await jest.advanceTimersByTimeAsync(DELAY);

		expect(backend.upsert).not.toHaveBeenCalled();
	});

	it('sends nothing and keeps nothing when no index is open', async () => {
		const backend = createBackend();
		let active: ISearchIndexBackend | undefined;
		const writer = createSearchIndexWriter({ getBackend: () => active, delayMs: DELAY });

		writer.index(message('before-open'));
		active = backend;
		await jest.advanceTimersByTimeAsync(DELAY);

		expect(backend.upsert).not.toHaveBeenCalled();
	});

	it('drops the queued documents when the index closes before the flush (logout)', async () => {
		const backend = createBackend();
		let active: ISearchIndexBackend | undefined = backend;
		const writer = createSearchIndexWriter({ getBackend: () => active, delayMs: DELAY });

		writer.index(message('m1'));
		active = undefined;
		await jest.advanceTimersByTimeAsync(DELAY);

		expect(backend.upsert).not.toHaveBeenCalled();
	});

	it('does not send the documents queued for one user to the index of the next user', async () => {
		const first = createBackend();
		const second = createBackend();
		let active: ISearchIndexBackend | undefined = first;
		const writer = createSearchIndexWriter({ getBackend: () => active, delayMs: DELAY });

		writer.index(message('of-first-user'));
		active = second;
		writer.index(message('of-second-user'));
		await jest.advanceTimersByTimeAsync(DELAY);

		expect(first.upsert).not.toHaveBeenCalled();
		expect(second.upsert).toHaveBeenCalledTimes(1);
		expect(second.upsert.mock.calls[0][0].map((doc) => doc.id)).toEqual(['of-second-user']);
	});

	it('keeps only the last version of a message that changes in one window', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		writer.index(message('m1', { msg: 'first text' }));
		writer.index(message('m1', { msg: 'edited text' }));
		await jest.advanceTimersByTimeAsync(DELAY);

		expect(backend.upsert).toHaveBeenCalledTimes(1);
		expect(backend.upsert.mock.calls[0][0]).toHaveLength(1);
		expect(backend.upsert.mock.calls[0][0][0].body).toBe('edited text');
	});

	it('keeps the newest version of a message when the decrypt of an older version ends later in the same window', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		writer.index(message('m1', { msg: 'edited text', _updatedAt: new Date('2026-10-26T12:05:00Z') }));
		writer.index(message('m1', { msg: 'first text' }));
		await jest.advanceTimersByTimeAsync(DELAY);

		expect(backend.upsert.mock.calls.map(([docs]) => docs.map((doc) => doc.body))).toEqual([['edited text']]);
	});

	it('splits a large window into calls of at most 500 documents', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		for (let i = 0; i < 1201; i++) writer.index(message(`m${i}`));
		await jest.advanceTimersByTimeAsync(DELAY);

		const sizes = backend.upsert.mock.calls.map(([docs]) => docs.length);
		expect(sizes).toEqual([500, 500, 201]);
	});

	it('splits a window so that no call has more than 2 MiB of body characters', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		for (let i = 0; i < 70; i++) writer.index(message(`big${i}`, { msg: 'x'.repeat(MAX_SEARCH_DOC_BODY_LENGTH) }));
		await jest.advanceTimersByTimeAsync(DELAY);

		const totals = backend.upsert.mock.calls.map(([docs]) => docs.reduce((sum, doc) => sum + doc.body.length, 0));
		expect(totals.every((total) => total <= 2 * 1024 * 1024)).toBe(true);
		expect(backend.upsert.mock.calls.flatMap(([docs]) => docs)).toHaveLength(70);
	});

	it('reports a failed call once, with no retry and no cut body, and keeps working for the next window', async () => {
		const backend = createBackend();
		const onError = jest.fn();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY, onError });
		backend.upsert.mockRejectedValueOnce(new Error('index busy'));

		writer.index(message('m1'));
		await jest.advanceTimersByTimeAsync(DELAY);
		writer.index(message('m2'));
		await jest.advanceTimersByTimeAsync(DELAY);

		expect(onError).toHaveBeenCalledTimes(1);
		expect(backend.upsert).toHaveBeenCalledTimes(2);
		expect(backend.upsert.mock.calls[1][0].map((doc) => doc.id)).toEqual(['m2']);
	});

	it('does not change the message that it indexes', () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });
		const original = message('m1');
		const copy = { ...original, u: { ...original.u } };

		writer.index(original);

		expect(original).toEqual(copy);
	});

	it('flush sends the queue at once', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		writer.index(message('m1'));
		await writer.flush();

		expect(backend.upsert).toHaveBeenCalledTimes(1);
	});
});

describe('createSearchIndexWriter with a rejected batch', () => {
	beforeEach(() => {
		jest.useFakeTimers();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	const rejecting = (isRejected: (doc: E2EESearchDoc) => boolean) => {
		const backend = createBackend();
		const accepted: E2EESearchDoc[] = [];
		backend.upsert.mockImplementation(async (docs) => {
			// What the page reads after the bridge: the error name survives only in the message.
			if (docs.some(isRejected)) throw new Error("Error invoking remote method 'e2ee-search': E2EESearchInputError: docs are not valid");
			accepted.push(...docs);
		});
		return { backend, accepted };
	};

	it('splits a rejected batch in halves and retries each half, down to single documents', async () => {
		const { backend, accepted } = rejecting((doc) => doc.id === 'm3');
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		for (let i = 0; i < 8; i++) writer.index(message(`m${i}`));
		await writer.flush();

		expect(accepted.map((doc) => doc.id).sort()).toEqual(['m0', 'm1', 'm2', 'm4', 'm5', 'm6', 'm7']);
		expect(backend.upsert.mock.calls.map(([docs]) => docs.length)).toEqual([8, 4, 2, 2, 1, 1, 1, 4]);
	});

	it('does not split a batch when the call failed for a reason other than its documents', async () => {
		const backend = createBackend();
		backend.upsert.mockRejectedValue(new Error('database is locked'));
		const onWarn = jest.fn();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY, onWarn });

		for (let i = 0; i < 8; i++) writer.index(message(`m${i}`));

		await expect(writer.flush({ throwOnError: true })).rejects.toThrow('database is locked');
		expect(backend.upsert).toHaveBeenCalledTimes(1);
		expect(onWarn).not.toHaveBeenCalled();
	});

	it('sends no other call when the index is full, and rejects the flush with the quota error once', async () => {
		const backend = createBackend();
		// What the page reads after the bridge: the error name survives only in the message.
		const full = new Error("Error invoking remote method 'e2ee-search': E2EESearchQuotaError: E2EE search index has more than 10 docs");
		backend.upsert.mockRejectedValue(full);
		const onError = jest.fn();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY, onError });

		for (let i = 0; i < 600; i++) writer.index(message(`m${i}`));

		await expect(writer.flush({ throwOnError: true })).rejects.toBe(full);
		expect(backend.upsert).toHaveBeenCalledTimes(1);
		expect(onError).toHaveBeenCalledTimes(1);
	});

	it('cuts the body of a single rejected document and retries it once', async () => {
		const { backend, accepted } = rejecting((doc) => doc.body.length > 20);
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		writer.index(message('m1', { msg: 'first words then many more words' }));
		await writer.flush();

		expect(accepted).toHaveLength(1);
		expect(accepted[0]).toMatchObject({ id: 'm1', body: 'first words then' });
		expect(backend.upsert).toHaveBeenCalledTimes(2);
	});

	it('reports a document that is still rejected with its body cut, logs it by id without its text, and indexes the others', async () => {
		const { backend, accepted } = rejecting((doc) => doc.id === 'bad');
		const onError = jest.fn();
		const onWarn = jest.fn();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY, onError, onWarn });

		writer.index(message('ok'));
		writer.index(message('bad'));
		await writer.flush();

		expect(accepted.map((doc) => doc.id)).toEqual(['ok']);
		expect(backend.upsert.mock.calls.filter(([docs]) => docs.length === 1 && docs[0].id === 'bad')).toHaveLength(2);
		expect(onError).toHaveBeenCalledTimes(1);
		const warnings = onWarn.mock.calls.map(([text]) => text).join('\n');
		expect(warnings).toMatch(/2 documents/);
		expect(warnings).toMatch(/bad/);
		expect(warnings).not.toMatch(/secret words/);
	});

	it('rejects a flush with throwOnError when a document is not indexed, also one that a timed flush sent, and reports it once', async () => {
		const { backend } = rejecting((doc) => doc.id === 'bad');
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		writer.index(message('bad'));
		await jest.advanceTimersByTimeAsync(DELAY);
		writer.index(message('ok'));

		await expect(writer.flush({ throwOnError: true })).rejects.toThrow('docs are not valid');
		await expect(writer.flush({ throwOnError: true })).resolves.toBeUndefined();
	});

	it('does not reject a flush with throwOnError of the next index with a document that the previous index rejected', async () => {
		const { backend: first } = rejecting((doc) => doc.id === 'bad');
		const second = createBackend();
		let active: ISearchIndexBackend | undefined = first;
		const writer = createSearchIndexWriter({ getBackend: () => active, delayMs: DELAY });

		writer.index(message('bad'));
		await jest.advanceTimersByTimeAsync(DELAY);
		active = second;
		writer.index(message('ok'));

		await expect(writer.flush({ throwOnError: true })).resolves.toBeUndefined();
		expect(second.upsert).toHaveBeenCalledTimes(1);
	});

	it('rejects a flush with throwOnError with the failure of the open index when the previous index left one unreported', async () => {
		const first = createBackend();
		first.upsert.mockRejectedValue(new Error('first index rejected it'));
		const second = createBackend();
		second.upsert.mockRejectedValue(new Error('second index rejected it'));
		let active: ISearchIndexBackend | undefined = first;
		const writer = createSearchIndexWriter({ getBackend: () => active, delayMs: DELAY });

		writer.index(message('m1'));
		await jest.advanceTimersByTimeAsync(DELAY);
		active = second;
		writer.index(message('m2'));
		await jest.advanceTimersByTimeAsync(DELAY);

		await expect(writer.flush({ throwOnError: true })).rejects.toThrow('second index rejected it');
	});

	it('resolves a flush with throwOnError when the index took every document, and a plain flush when it did not', async () => {
		const { backend } = rejecting((doc) => doc.id === 'bad');
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		writer.index(message('ok'));
		await expect(writer.flush({ throwOnError: true })).resolves.toBeUndefined();
		writer.index(message('bad'));
		await expect(writer.flush()).resolves.toBeUndefined();
	});

	it('stops the retries when the index closes', async () => {
		let open = true;
		const backend = createBackend();
		backend.upsert.mockImplementation(async () => {
			open = false;
			throw new Error('index is not open');
		});
		const writer = createSearchIndexWriter({ getBackend: () => (open ? backend : undefined), delayMs: DELAY });

		writer.index(message('m1'));
		writer.index(message('m2'));
		await writer.flush();

		expect(backend.upsert).toHaveBeenCalledTimes(1);
	});
});

describe('createSearchIndexWriter remove', () => {
	beforeEach(() => {
		jest.useFakeTimers();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('removes a deleted message from the index', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		await writer.remove(['m1']);

		expect(backend.remove).toHaveBeenCalledWith(['m1']);
	});

	it('drops a queued document of a message that is deleted before the flush', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		writer.index(message('m1'));
		writer.index(message('m2'));
		await writer.remove(['m1']);
		await jest.advanceTimersByTimeAsync(DELAY);

		expect(backend.upsert.mock.calls.flatMap(([docs]) => docs.map((doc) => doc.id))).toEqual(['m2']);
		expect(backend.remove).toHaveBeenCalledWith(['m1']);
	});

	it('sends the remove after an upsert of the same message that is in flight', async () => {
		const backend = createBackend();
		const order: string[] = [];
		let finishUpsert: () => void = () => undefined;
		backend.upsert.mockImplementationOnce(
			() =>
				new Promise<void>((resolve) => {
					finishUpsert = () => {
						order.push('upsert');
						resolve();
					};
				}),
		);
		backend.remove.mockImplementation(async () => {
			order.push('remove');
		});
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		writer.index(message('m1'));
		await jest.advanceTimersByTimeAsync(DELAY);
		const removed = writer.remove(['m1']);
		await jest.advanceTimersByTimeAsync(0);
		finishUpsert();
		await removed;

		expect(order).toEqual(['upsert', 'remove']);
	});

	it('does not index again a message that was deleted (a decrypt that ends after the delete)', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		await writer.remove(['m1']);
		writer.index(message('m1'));
		await jest.advanceTimersByTimeAsync(DELAY);

		expect(backend.upsert).not.toHaveBeenCalled();
	});

	it('removes a message that arrives as a deletion placeholder, once, and does not index its old text again', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		writer.index(message('m1'));
		await jest.advanceTimersByTimeAsync(DELAY);
		const placeholder = message('m1', { t: 'rm', msg: '', e2e: undefined });
		writer.index(placeholder);
		writer.index(placeholder);
		await writer.flush();
		writer.index(message('m1'));
		await jest.advanceTimersByTimeAsync(DELAY);

		expect(backend.remove.mock.calls).toEqual([[['m1']]]);
		expect(backend.upsert).toHaveBeenCalledTimes(1);
	});

	it('sends no remove for a deletion placeholder or an emptied message of a room that the device does not index', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY, isRoomSubscribed: (rid) => rid === 'room1' });

		writer.index(message('m1', { rid: 'other', t: 'rm', msg: '', e2e: undefined }));
		writer.index(message('m2', { rid: 'other', msg: '' }));
		await writer.flush();

		expect(backend.remove).not.toHaveBeenCalled();
	});

	it('drops a queued document of a message that becomes a deletion placeholder before the flush', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		writer.index(message('m1'));
		writer.index(message('m1', { t: 'rm', msg: '' }));
		await jest.advanceTimersByTimeAsync(DELAY);

		expect(backend.upsert).not.toHaveBeenCalled();
		expect(backend.remove).toHaveBeenCalledWith(['m1']);
	});

	it('removes the old document of a message that an edit left with no text, and indexes it again after a new edit', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		writer.index(message('m1'));
		await jest.advanceTimersByTimeAsync(DELAY);
		writer.index(message('m1', { msg: '  ' }));
		await writer.flush();
		writer.index(message('m1', { msg: 'new words' }));
		await jest.advanceTimersByTimeAsync(DELAY);

		expect(backend.remove).toHaveBeenCalledWith(['m1']);
		expect(backend.upsert.mock.calls.map(([docs]) => docs.map((doc) => doc.body))).toEqual([['secret words m1'], ['new words']]);
	});

	it('does not remove a message that failed to decrypt or is not decrypted yet', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		writer.index(message('m1', { e2e: 'pending', msg: '' }));
		writer.index(message('m2', { msg: '', decryptFailed: true } as Partial<IMessage>));
		await writer.flush();

		expect(backend.remove).not.toHaveBeenCalled();
	});

	it('indexes again a message whose document was only dropped (not deleted)', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		await writer.remove(['m1'], { deleted: false });
		writer.index(message('m1'));
		await jest.advanceTimersByTimeAsync(DELAY);

		expect(backend.remove).toHaveBeenCalledWith(['m1']);
		expect(backend.upsert.mock.calls.flatMap(([docs]) => docs.map((doc) => doc.id))).toEqual(['m1']);
	});

	it('sends no remove when no index is open', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => undefined, delayMs: DELAY });

		await writer.remove(['m1']);

		expect(backend.remove).not.toHaveBeenCalled();
	});

	it('splits a large remove into calls of at most 500 ids', async () => {
		const backend = createBackend();
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		await writer.remove(Array.from({ length: 1201 }, (_, i) => `m${i}`));

		expect(backend.remove.mock.calls.map(([ids]) => ids.length)).toEqual([500, 500, 201]);
	});

	it('rejects the next flush with throwOnError when the remove of an emptied message failed, and indexes a later edit', async () => {
		const backend = createBackend();
		backend.remove.mockRejectedValueOnce(new Error('remove failed'));
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

		writer.bindToOpenIndex({ depthChecked: true })(message('m1', { msg: '  ' }));
		await expect(writer.flush({ throwOnError: true })).rejects.toThrow('remove failed');

		writer.index(message('m1', { msg: 'new words' }));
		await expect(writer.flush({ throwOnError: true })).resolves.toBeUndefined();
		expect(backend.upsert.mock.calls.map(([docs]) => docs.map((doc) => doc.body))).toEqual([['new words']]);
	});

	it('reports a failed remove', async () => {
		const backend = createBackend();
		const onError = jest.fn();
		backend.remove.mockRejectedValueOnce(new Error('closed'));
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY, onError });

		await writer.remove(['m1']);

		expect(onError).toHaveBeenCalledTimes(1);
	});
	describe('bindToOpenIndex', () => {
		it('drops a message whose decrypt started for an index that closed before it ended, when another index is open', async () => {
			const first = createBackend();
			const second = createBackend();
			let current: ISearchIndexBackend | undefined = first;
			const writer = createSearchIndexWriter({ getBackend: () => current, delayMs: DELAY });

			const indexDecrypted = writer.bindToOpenIndex();
			current = second;
			indexDecrypted(message('of-the-first-user'));
			writer.index(message('of-the-second-user'));
			await jest.advanceTimersByTimeAsync(DELAY);

			expect(first.upsert).not.toHaveBeenCalled();
			expect(second.upsert).toHaveBeenCalledTimes(1);
			expect(second.upsert.mock.calls[0][0].map((doc) => doc.id)).toEqual(['of-the-second-user']);
		});

		it('drops a message whose decrypt started while no index was open', async () => {
			const backend = createBackend();
			let current: ISearchIndexBackend | undefined;
			const writer = createSearchIndexWriter({ getBackend: () => current, delayMs: DELAY });

			const indexDecrypted = writer.bindToOpenIndex();
			current = backend;
			indexDecrypted(message('m1'));
			await jest.advanceTimersByTimeAsync(DELAY);

			expect(backend.upsert).not.toHaveBeenCalled();
		});

		it('indexes the message when the same index is still open', async () => {
			const backend = createBackend();
			const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });

			writer.bindToOpenIndex()(message('m1'));
			await jest.advanceTimersByTimeAsync(DELAY);

			expect(backend.upsert.mock.calls[0][0].map((doc) => doc.id)).toEqual(['m1']);
		});
	});

	describe('changes', () => {
		it('tells the subscribers after an upsert and after a remove, and counts the changes', async () => {
			const backend = createBackend();
			const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY });
			const listener = jest.fn();
			const unsubscribe = writer.subscribe(listener);

			writer.index(message('m1'));
			await writer.flush();
			expect(listener).toHaveBeenCalledTimes(1);
			expect(writer.getVersion()).toBe(1);
			await writer.remove(['m1']);

			expect(listener).toHaveBeenCalledTimes(2);
			expect(writer.getVersion()).toBe(2);
			unsubscribe();
			writer.index(message('m2'));
			await writer.flush();
			expect(listener).toHaveBeenCalledTimes(2);
		});
	});

	describe('remove with throwOnError', () => {
		it('rejects when the index rejected the remove, and resolves without it', async () => {
			const backend = createBackend();
			backend.remove.mockRejectedValue(new Error('remove failed'));
			const onError = jest.fn();
			const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY, onError });

			await expect(writer.remove(['m1'], { throwOnError: true })).rejects.toThrow('remove failed');
			await expect(writer.remove(['m2'])).resolves.toBeUndefined();
			expect(onError).toHaveBeenCalledTimes(2);
		});
	});
});

describe('createSearchIndexWriter with a per-room message limit', () => {
	const T = Date.parse('2026-10-20T00:00:00Z');
	const at = (ms: number) => ({ ts: new Date(ms), _updatedAt: new Date(ms) });

	const setup = (state: E2EESearchRoomState | undefined, maxMessages: number | undefined) => {
		const backend = createBackend();
		backend.getRoomState.mockResolvedValue(state);
		const writer = createSearchIndexWriter({ getBackend: () => backend, delayMs: DELAY, getMaxMessagesPerRoom: () => maxMessages });
		const upserted = () => backend.upsert.mock.calls.flatMap(([docs]) => docs.map((doc) => doc.id));
		return { backend, writer, upserted };
	};

	it('keeps a room-view message older than limitedSince out of a room that the message limit stopped', async () => {
		const { writer, upserted } = setup({ backfillDone: true, limitedSince: T, limitedBy: { maxMessages: 90 } }, 90);

		writer.index(message('old', at(T - 1)));
		writer.index(message('edge', at(T)));
		writer.index(message('new', at(T + 1000)));
		await writer.flush();

		expect(upserted()).toEqual(['edge', 'new']);
	});

	it('keeps a room-view message updated before the backfill cursor out while that backfill runs', async () => {
		const { writer, upserted } = setup({ backfillDone: false, backfillCursor: `${T}_abc`, lastUpdate: T + 5000 }, 90);

		writer.index(message('old', at(T - 1)));
		writer.index(message('new', at(T + 1)));
		await writer.flush();

		expect(upserted()).toEqual(['new']);
	});

	it('indexes a crawler message below the range, because the crawler counts it itself', async () => {
		const { writer, upserted } = setup({ backfillDone: true, limitedSince: T, limitedBy: { maxMessages: 90 } }, 90);

		writer.bindToOpenIndex({ depthChecked: true })(message('crawled', at(T - 1)));
		await writer.flush();

		expect(upserted()).toEqual(['crawled']);
	});

	it('keeps a newer crawler version below the range when the room view loads an older version of the message later', async () => {
		const { writer, upserted } = setup({ backfillDone: true, limitedSince: T, limitedBy: { maxMessages: 90 } }, 90);

		writer.bindToOpenIndex({ depthChecked: true })(message('crawled', at(T - 1)));
		writer.index(message('crawled', at(T - 2)));
		await writer.flush();

		expect(upserted()).toEqual(['crawled']);
	});

	it('indexes an old room-view message with no message limit, and reads no room state for it', async () => {
		const { backend, writer, upserted } = setup({ backfillDone: true, limitedSince: T, limitedBy: { maxMessages: 90 } }, undefined);

		writer.index(message('old', at(T - 1)));
		await writer.flush();

		expect(upserted()).toEqual(['old']);
		expect(backend.getRoomState).not.toHaveBeenCalled();
	});

	it.each([
		['the depth limit, not the message limit, stopped the room', { backfillDone: true, limitedSince: T, limitedBy: { maxAgeMs: 1000 } }],
		['the backfill reached the first message', { backfillDone: true }],
		['the room has no backfill state yet', undefined],
	] as const)('indexes an old room-view message when %s', async (_case, state) => {
		const { writer, upserted } = setup(state, 90);

		writer.index(message('old', at(T - 1)));
		await writer.flush();

		expect(upserted()).toEqual(['old']);
	});

	it('indexes the documents when the room state cannot be read', async () => {
		const { backend, writer, upserted } = setup(undefined, 90);
		backend.getRoomState.mockRejectedValueOnce(new Error('index busy'));

		writer.index(message('old', at(T - 1)));
		await writer.flush();

		expect(upserted()).toEqual(['old']);
	});
});
