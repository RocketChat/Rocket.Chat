import { after, before, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const findBefore = sinon.stub();
const findBetween = sinon.stub();
const countBetween = sinon.stub();
const readerAccess = [{ policyId: '2.999.1', classifications: [1, 2, 3], keys: ['2.999.1.2|permissive|840'] }];

let loadRoomHistory: any;

const pageOf = (...timestamps: number[]) => ({
	toArray: async () => timestamps.map((ts, i) => ({ _id: `m${i}`, rid: 'room', ts: new Date(ts) })),
});

describe('loadRoomHistory', () => {
	before(async () => {
		mock.module('../../settings/cached', { exports: { settings: { get: () => [] } } });
		mock.module('../utils/lib/normalizeMessagesForUser', {
			exports: { normalizeMessagesForUser: async (messages: unknown[]) => messages },
		});
		mock.module('./securityLabels', {
			exports: { getReaderAccess: async (uid?: string) => (uid === 'bob' ? readerAccess : []) },
		});
		({ loadRoomHistory } = await import('./loadRoomHistory'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Messages', {
			findVisibleByRoomIdBeforeTimestampNotContainingTypes: findBefore,
			findVisibleByRoomIdBetweenTimestampsNotContainingTypes: findBetween,
			countVisibleByRoomIdBetweenTimestampsNotContainingTypes: countBetween,
		});
	});

	it('should offer the neighbouring pages from the edges of the page returned', async () => {
		findBefore.returns(pageOf(3000, 2000, 1000));

		const { cursor } = await loadRoomHistory({ room: { _id: 'room' }, previous: '5000', count: 2 });

		expect(cursor).to.deep.equal({ next: '3000', previous: '2000' });
	});

	it('should never offer a cursor before 1970', async () => {
		findBefore.returns(pageOf(-836412432, -836413432, -836414432));

		const { messages, cursor } = await loadRoomHistory({ room: { _id: 'room' }, previous: '5000', count: 2 });

		expect(messages).to.have.lengthOf(2);
		expect(cursor).to.deep.equal({ next: '0', previous: null });
	});

	it('should limit the page, the first unread and the unread count to what the reader may read', async () => {
		findBefore.reset();
		findBefore.returns(pageOf(5000, 4000));
		findBetween.reset();
		findBetween.returns(pageOf(3000));
		countBetween.reset();
		countBetween.resolves(1);

		const { unreadNotLoaded } = await loadRoomHistory({ room: { _id: 'room' }, userId: 'bob', lastSeen: new Date(1000), count: 2 });

		expect(unreadNotLoaded).to.equal(1);
		expect(findBefore.firstCall.args.at(-1)).to.equal(readerAccess);
		expect(findBetween.firstCall.args.at(-1)).to.equal(readerAccess);
		expect(countBetween.firstCall.args.at(-1)).to.equal(readerAccess);
	});

	it('should match no labeled message for a reader without clearances', async () => {
		findBefore.reset();
		findBefore.returns(pageOf(5000));

		await loadRoomHistory({ room: { _id: 'room' }, count: 2 });

		expect(findBefore.firstCall.args.at(-1)).to.deep.equal([]);
	});
});
