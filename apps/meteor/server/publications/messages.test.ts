import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import type { FindOptions } from 'mongodb';
import sinon from 'sinon';

const messagesMock = {
	findForUpdates: sinon.stub(),
	trashFindDeletedAfter: sinon.stub(),
	trashFind: sinon.stub(),
	findForUpdatesFromCursor: sinon.stub(),
	trashFindDeletedFromCursor: sinon.stub(),
};

const canAccessRoomIdAsyncStub = sinon.stub().resolves(true);
const getChannelHistoryStub = sinon.stub();

let extractTimestampFromCursor: any;
let mountCursorQuery: any;
let mountCursorFromMessage: any;
let mountNextCursor: any;
let mountPreviousCursor: any;
let handleWithoutPagination: any;
let handleCursorPagination: any;
let getMessageHistory: any;

describe('messages', () => {
	before(async () => {
		mock.module('../lib/authorization/canAccessRoom', {
			exports: {
				canAccessRoomIdAsync: canAccessRoomIdAsyncStub,
			},
		});
		mock.module('../meteor-methods/messages/getChannelHistory', {
			exports: {
				getChannelHistory: getChannelHistoryStub,
			},
		});
		mock.module('@rocket.chat/core-services', { exports: { ClientSafeError } });
		({
			extractTimestampFromCursor,
			mountCursorQuery,
			mountCursorFromMessage,
			mountNextCursor,
			mountPreviousCursor,
			handleWithoutPagination,
			handleCursorPagination,
			getMessageHistory,
		} = await import('./messages'));
	});

	after(() => mock.restoreAll());

	describe('extractTimestampFromCursor', () => {
		it('should return the correct timestamp', () => {
			const cursor = new Date('2024-01-01T00:00:00.000Z').getTime().toString();
			const timestamp = extractTimestampFromCursor(cursor);
			expect(timestamp).to.be.an.instanceOf(Date);
			expect(timestamp.getTime()).to.equal(parseInt(cursor, 10));
		});

		it('should handle non-date compliant string', () => {
			expect(() => extractTimestampFromCursor('not-a-date')).to.throw(Error, 'Invalid Date');
		});
	});

	describe('mountCursorQuery', () => {
		const mockDate = new Date('2024-01-01T00:00:00.000Z').getTime();

		it('should return a position after the time when next is provided', () => {
			const result = mountCursorQuery({ next: mockDate.toString() });
			expect(result.cursor).to.deep.equal({ at: new Date(mockDate) });
		});

		it('should return a position before the time when previous is provided', () => {
			const result = mountCursorQuery({ previous: mockDate.toString() });
			expect(result.cursor).to.deep.equal({ at: new Date(mockDate), before: true });
		});

		it('should read the _id of a compound cursor, also an empty one', () => {
			expect(mountCursorQuery({ next: `${mockDate}_abc`, count: 10 }).cursor).to.deep.equal({ at: new Date(mockDate), id: 'abc' });
			expect(mountCursorQuery({ previous: `${mockDate}_`, count: 10 }).cursor).to.deep.equal({
				at: new Date(mockDate),
				id: '',
				before: true,
			});
		});

		it('should reject a compound cursor without a valid time', () => {
			expect(() => mountCursorQuery({ next: 'abc_def', count: 10 })).to.throw(Error, 'Invalid Date');
		});

		it('should return the start of time and ascending sort when neither next nor previous is provided', () => {
			const result = mountCursorQuery({ count: 10 });
			expect(result.cursor).to.deep.equal({ at: new Date(0) });
			expect(result.options).to.deep.equal({ sort: { _updatedAt: 1, _id: 1 } });
		});

		it('should return ascending sort when next is provided', () => {
			const result = mountCursorQuery({ next: mockDate.toString(), count: 10 });
			expect(result.options).to.deep.equal({ sort: { _updatedAt: 1, _id: 1 }, limit: 10 + 1 });
		});

		it('should return descending sort when previous is provided', () => {
			const result = mountCursorQuery({ previous: mockDate.toString(), count: 10 });
			expect(result.options).to.deep.equal({ sort: { _updatedAt: -1, _id: -1 }, limit: 10 + 1 });
		});

		it('should sort DELETED pages by deletion time', () => {
			const result = mountCursorQuery({ next: mockDate.toString(), count: 10, type: 'DELETED' });
			expect(result.options).to.deep.equal({ sort: { _deletedAt: 1, _id: 1 }, limit: 10 + 1 });
		});
	});

	describe('mountCursorFromMessage', () => {
		it('should return the updated timestamp for UPDATED type', () => {
			const message: Pick<IMessage, '_updatedAt'> = {
				_updatedAt: new Date('2024-01-01T00:00:00Z'),
			};

			const result = mountCursorFromMessage(message, 'UPDATED');
			expect(result).to.equal(`${message._updatedAt.getTime()}`);
		});

		it('should return the deleted timestamp for DELETED type', () => {
			const message: Partial<IMessage> & { _deletedAt: Date } = {
				_deletedAt: new Date('2024-01-01T00:00:00Z'),
			};

			const result = mountCursorFromMessage(message, 'DELETED');
			expect(result).to.equal(`${message._deletedAt.getTime()}`);
		});

		it('should add the _id for a compound cursor', () => {
			const message: Pick<IMessage, '_id' | '_updatedAt'> = {
				_id: 'abc',
				_updatedAt: new Date('2024-01-01T00:00:00Z'),
			};

			expect(mountCursorFromMessage(message, 'UPDATED', true)).to.equal(`${message._updatedAt.getTime()}_abc`);
		});

		it('should throw an error if DELETED type and _deletedAt is not present', () => {
			const message: Pick<IMessage, '_updatedAt'> = {
				_updatedAt: new Date('2024-01-01T00:00:00Z'),
			};

			expect(() => mountCursorFromMessage(message, 'DELETED')).to.throw(ClientSafeError, 'Cursor not found');
		});
	});

	describe('mountNextCursor', () => {
		const mockMessage = (timestamp: number): Pick<IMessage, '_id' | 'ts' | '_updatedAt'> => ({
			_id: '1',
			ts: new Date(timestamp),
			_updatedAt: new Date(timestamp),
		});

		it('should return null if messages array is empty', () => {
			expect(mountNextCursor([], 10, 'UPDATED')).to.be.null;
		});

		it('should return the first message cursor if previous is provided', () => {
			const messages = [mockMessage(1000), mockMessage(2000)];
			expect(mountNextCursor(messages, 10, 'UPDATED', undefined, 'prev')).to.equal('1000');
		});

		it('should return null if messages length is less than or equal to count and next is provided', () => {
			const messages = [mockMessage(1000), mockMessage(2000)];
			expect(mountNextCursor(messages, 2, 'UPDATED', 'next')).to.be.null;
		});

		it('should return the second last message cursor if messages length is greater than count and next is provided', () => {
			const messages = [mockMessage(1000), mockMessage(2000), mockMessage(3000)];
			expect(mountNextCursor(messages, 2, 'UPDATED', 'next')).to.equal('2000');
		});

		it('should return the last message cursor if no next or previous is provided', () => {
			const messages = [mockMessage(1000), mockMessage(2000)];
			expect(mountNextCursor(messages, 10, 'UPDATED')).to.equal('2000');
		});
	});

	describe('mountPreviousCursor', () => {
		const mockMessage = (timestamp: number): Pick<IMessage, '_id' | 'ts' | '_updatedAt'> => ({
			_id: '1',
			ts: new Date(timestamp),
			_updatedAt: new Date(timestamp),
		});

		it('should return null if messages array is empty', () => {
			expect(mountPreviousCursor([], 10, 'UPDATED')).to.be.null;
		});

		it('should return the first message cursor if messages length is less than or equal to count and next is provided', () => {
			const messages = [mockMessage(1000)];
			expect(mountPreviousCursor(messages, 1, 'UPDATED', 'nextCursor')).to.equal('1000');
		});

		it('should return the first message cursor if messages length is greater than count and next is provided', () => {
			const messages = [mockMessage(1000), mockMessage(2000)];
			expect(mountPreviousCursor(messages, 1, 'UPDATED', 'nextCursor')).to.equal('1000');
		});

		it('should return null if messages length is less than or equal to count and previous is provided', () => {
			const messages = [mockMessage(1000)];
			expect(mountPreviousCursor(messages, 1, 'UPDATED', undefined, 'previousCursor')).to.be.null;
		});

		it('should return the second last message cursor if messages length is greater than count and previous is provided', () => {
			const messages = [mockMessage(1000), mockMessage(2000), mockMessage(3000)];
			expect(mountPreviousCursor(messages, 2, 'UPDATED', undefined, 'previousCursor')).to.equal('2000');
		});

		it('should return the first message cursor if no next or previous is provided', () => {
			const messages = [mockMessage(1000)];
			expect(mountPreviousCursor(messages, 1, 'UPDATED')).to.equal('1000');
		});
	});

	describe('handleWithoutPagination', () => {
		before(() => {
			mockModel('Messages', messagesMock);
		});

		afterEach(() => {
			messagesMock.findForUpdates.reset();
			messagesMock.trashFindDeletedAfter.reset();
		});

		it('should return updated and deleted messages', async () => {
			const rid = 'roomId';
			const lastUpdate = new Date();

			const updatedMessages = [{ _id: '1', text: 'Hello' }];
			const deletedMessages = [{ _id: '2', _deletedAt: new Date() }];

			messagesMock.findForUpdates.returns({ toArray: sinon.stub().resolves(updatedMessages) });
			messagesMock.trashFindDeletedAfter.returns({ toArray: sinon.stub().resolves(deletedMessages) });

			const result = await handleWithoutPagination(rid, lastUpdate);

			expect(result).to.deep.equal({
				updated: updatedMessages,
				deleted: deletedMessages,
			});

			sinon.assert.calledWith(messagesMock.findForUpdates, rid, { updatedAt: { $gt: lastUpdate }, minTs: undefined }, { sort: { ts: -1 } });
			sinon.assert.calledWith(
				messagesMock.trashFindDeletedAfter,
				lastUpdate,
				{ rid },
				{ projection: { _id: 1, _deletedAt: 1 }, sort: { ts: -1 } },
			);
		});

		it('should bound both queries by `ts` when fromTs is provided', async () => {
			const rid = 'roomId';
			const lastUpdate = new Date('2024-01-02T00:00:00.000Z');
			const fromTs = new Date('2024-01-01T00:00:00.000Z');

			messagesMock.findForUpdates.returns({ toArray: sinon.stub().resolves([]) });
			messagesMock.trashFindDeletedAfter.returns({ toArray: sinon.stub().resolves([]) });

			await handleWithoutPagination(rid, lastUpdate, fromTs);

			sinon.assert.calledWith(messagesMock.findForUpdates, rid, { updatedAt: { $gt: lastUpdate }, minTs: fromTs }, { sort: { ts: -1 } });
			sinon.assert.calledWith(
				messagesMock.trashFindDeletedAfter,
				lastUpdate,
				{ rid, ts: { $gte: fromTs } },
				{ projection: { _id: 1, _deletedAt: 1 }, sort: { ts: -1 } },
			);
		});

		it('should handle empty results', async () => {
			const rid = 'roomId';
			const lastUpdate = new Date();

			messagesMock.findForUpdates.returns({ toArray: sinon.stub().resolves([]) });
			messagesMock.trashFindDeletedAfter.returns({ toArray: sinon.stub().resolves([]) });

			const result = await handleWithoutPagination(rid, lastUpdate);

			expect(result).to.deep.equal({
				updated: [],
				deleted: [],
			});
		});
	});

	describe('handleCursorPagination', () => {
		before(() => {
			mockModel('Messages', messagesMock);
		});

		it('should return updated messages and cursor when type is UPDATED', async () => {
			const rid = 'roomId';
			const count = 10;
			const messages = [{ _id: 'msg1', _updatedAt: new Date('2024-01-01T00:00:00Z') }];
			messagesMock.findForUpdatesFromCursor.returns({ toArray: sinon.stub().resolves(messages) });

			const result = await handleCursorPagination('UPDATED', rid, count);

			expect(messagesMock.findForUpdatesFromCursor.calledOnce).to.be.true;
			// the cursor path has no `ts` bound to apply — it paginates on `_updatedAt` alone
			sinon.assert.calledWith(messagesMock.findForUpdatesFromCursor, rid, { at: new Date(0) }, { sort: { _updatedAt: 1, _id: 1 } });
			expect(result.updated).to.deep.equal(messages);
			expect(result.cursor).to.have.keys(['next', 'previous']);
		});

		it('should return deleted messages and cursor when type is DELETED', async () => {
			const rid = 'roomId';
			const count = 10;
			const messages = [{ _id: 'msg1', _deletedAt: new Date() }];
			messagesMock.trashFindDeletedFromCursor.returns({ toArray: sinon.stub().resolves(messages) });

			const result = await handleCursorPagination('DELETED', rid, count);

			expect(messagesMock.trashFindDeletedFromCursor.calledOnce).to.be.true;
			expect(result.deleted).to.deep.equal(messages);
			expect(result.cursor).to.have.keys(['next', 'previous']);
		});

		it('should handle empty response correctly', async () => {
			const rid = 'roomId';
			const count = 10;
			messagesMock.findForUpdatesFromCursor.returns({ toArray: sinon.stub().resolves([]) });

			const result = await handleCursorPagination('UPDATED', rid, count);

			expect(result.updated).to.deep.equal([]);
			expect(result.cursor).to.deep.equal({ next: null, previous: null });
		});
	});

	describe('handleCursorPagination against an in-memory room', () => {
		type Row = { _id: string; _updatedAt: Date; _deletedAt?: Date };
		type Position = { at: Date; id?: string; before?: boolean };

		const room: { rows: Row[] } = { rows: [] };

		const valueOf = (value: unknown) => (value instanceof Date ? value.getTime() : value);
		const compare = (a: unknown, b: unknown) => {
			const [x, y] = [valueOf(a), valueOf(b)] as [number | string, number | string];
			if (x === y) return 0;
			return x < y ? -1 : 1;
		};

		// Applies a page position with the meaning that the model methods document, then the sort and limit of the caller.
		const pageOf = (field: '_updatedAt' | '_deletedAt', { at, id, before }: Position, options: FindOptions<IMessage>) => {
			const direction = before ? -1 : 1;
			const selected = room.rows.filter((row) => {
				const byTime = compare(row[field], at) * direction;
				return id === undefined || byTime !== 0 ? byTime > 0 : compare(row._id, id) * direction > 0;
			});
			const sort = Object.entries(options.sort as Record<string, 1 | -1>);
			selected.sort((a, b) => {
				for (const [key, order] of sort) {
					const byKey = compare(a[key as keyof Row], b[key as keyof Row]) * order;
					if (byKey) return byKey;
				}
				return 0;
			});
			return { toArray: async () => selected.slice(0, options.limit) };
		};

		const positionOf = (condition: { $gt?: Date; $lt?: Date }): Position =>
			condition.$lt ? { at: condition.$lt, before: true } : { at: condition.$gt as Date };

		before(() => {
			mockModel('Messages', messagesMock);
		});

		beforeEach(() => {
			messagesMock.findForUpdates.callsFake((_rid, { updatedAt }, options) => pageOf('_updatedAt', positionOf(updatedAt), options));
			messagesMock.trashFind.callsFake(({ _deletedAt }, options) => pageOf('_deletedAt', positionOf(_deletedAt), options));
			messagesMock.findForUpdatesFromCursor.callsFake((_rid, position, options) => pageOf('_updatedAt', position, options));
			messagesMock.trashFindDeletedFromCursor.callsFake((_rid, position, options) => pageOf('_deletedAt', position, options));
		});

		afterEach(() => {
			for (const stub of Object.values(messagesMock)) stub.reset();
		});

		const readAll = async (type: 'UPDATED' | 'DELETED', start: { next: string } | { previous: string }, count: number) => {
			const ids: string[] = [];
			const cursors: string[] = [];
			let position = start;
			for (let page = 0; page < 50; page++) {
				const result = await handleCursorPagination(
					type,
					'roomId',
					count,
					'next' in position ? position.next : undefined,
					'previous' in position ? position.previous : undefined,
				);
				ids.push(...(type === 'UPDATED' ? result.updated : result.deleted).map(({ _id }: IMessage) => _id));
				const cursor = 'next' in position ? result.cursor.next : result.cursor.previous;
				if (!cursor) return { ids, cursors };
				cursors.push(cursor);
				position = 'next' in position ? { next: cursor } : { previous: cursor };
			}
			throw new Error('the paging did not end');
		};

		const sameMillisecond = (count: number) =>
			Array.from({ length: count }, (_, i) => ({
				_id: `m${String(i).padStart(2, '0')}`,
				_updatedAt: new Date(1000),
				_deletedAt: new Date(1000),
			}));

		for (const type of ['UPDATED', 'DELETED'] as const) {
			it(`pages forward through ${type} records that share one millisecond with a compound cursor`, async () => {
				room.rows = sameMillisecond(25);

				const { ids, cursors } = await readAll(type, { next: '1000_' }, 10);

				expect(ids).to.deep.equal(room.rows.map(({ _id }) => _id));
				expect(cursors).to.deep.equal(['1000_m09', '1000_m19']);
			});

			it(`pages backward through ${type} records that share one millisecond with a compound cursor`, async () => {
				room.rows = sameMillisecond(25);

				const { ids, cursors } = await readAll(type, { previous: '2000_' }, 10);

				expect(ids).to.deep.equal(room.rows.map(({ _id }) => _id).reverse());
				expect(cursors).to.deep.equal(['1000_m15', '1000_m05']);
			});
		}

		it('keeps the time-only rules and cursors for a bare cursor', async () => {
			room.rows = Array.from({ length: 25 }, (_, i) => ({ _id: `m${i}`, _updatedAt: new Date(1000 + i) }));

			const forward = await readAll('UPDATED', { next: '999' }, 10);
			const backward = await readAll('UPDATED', { previous: '2000' }, 10);

			expect(forward.ids).to.deep.equal(room.rows.map(({ _id }) => _id));
			expect(forward.cursors).to.deep.equal(['1009', '1019']);
			expect(backward.ids).to.deep.equal(room.rows.map(({ _id }) => _id).reverse());
			expect(backward.cursors).to.deep.equal(['1015', '1005']);
		});

		it('orders DELETED pages by deletion time, also when the last updates are in the other order', async () => {
			room.rows = Array.from({ length: 15 }, (_, i) => ({
				_id: `d${String(i).padStart(2, '0')}`,
				_updatedAt: new Date(5000 - i),
				_deletedAt: new Date(1000 + i),
			}));

			const bare = await readAll('DELETED', { next: '0' }, 10);
			const compound = await readAll('DELETED', { next: '0_' }, 10);

			expect(bare.ids).to.deep.equal(room.rows.map(({ _id }) => _id));
			expect(compound.ids).to.deep.equal(room.rows.map(({ _id }) => _id));
		});
	});

	describe('getMessageHistory', () => {
		const rid = 'roomId';
		const fromId = 'userId';

		before(() => {
			mockModel('Messages', messagesMock);
		});

		const catchError = async (promise: Promise<unknown>): Promise<any> => {
			try {
				await promise;
			} catch (error) {
				return error;
			}

			throw new Error('expected the call to be rejected');
		};

		beforeEach(() => {
			messagesMock.findForUpdates.reset();
			messagesMock.trashFindDeletedAfter.reset();
			messagesMock.trashFind.reset();
			getChannelHistoryStub.reset();
		});

		it('should reject "fromTs" when combined with cursor pagination', async () => {
			const error = await catchError(getMessageHistory(rid, fromId, { fromTs: new Date(), type: 'UPDATED', next: '1704067200000' }));

			expect(error).to.have.property('error', 'error-fromTs-requires-lastUpdate');
			sinon.assert.notCalled(messagesMock.findForUpdates);
		});

		it('should reject "fromTs" when it would fall through to the channel history', async () => {
			const error = await catchError(getMessageHistory(rid, fromId, { fromTs: new Date() }));

			expect(error).to.have.property('error', 'error-fromTs-requires-lastUpdate');
			sinon.assert.notCalled(getChannelHistoryStub);
		});

		it('should bound the query by "fromTs" when "lastUpdate" is provided', async () => {
			const lastUpdate = new Date('2024-01-02T00:00:00.000Z');
			const fromTs = new Date('2024-01-01T00:00:00.000Z');

			messagesMock.findForUpdates.returns({ toArray: sinon.stub().resolves([]) });
			messagesMock.trashFindDeletedAfter.returns({ toArray: sinon.stub().resolves([]) });

			await getMessageHistory(rid, fromId, { lastUpdate, fromTs });

			sinon.assert.calledWith(messagesMock.findForUpdates, rid, { updatedAt: { $gt: lastUpdate }, minTs: fromTs }, { sort: { ts: -1 } });
		});
	});
});
