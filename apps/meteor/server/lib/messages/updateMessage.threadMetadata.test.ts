import { beforeEach, describe, it } from 'node:test';

import { expect } from 'chai';
import proxyquire from 'proxyquire';
import sinon from 'sinon';

const beforeSave = sinon.stub();
const updateOne = sinon.stub();
const { updateMessage } = proxyquire.noCallThru().load('./updateMessage', {
	'@rocket.chat/apps': { Apps: { self: undefined }, AppEvents: {} },
	'@rocket.chat/core-services': { Message: { beforeSave }, ClientSafeError: Error },
	'@rocket.chat/models': {
		Messages: { updateOne, findOneById: sinon.stub().resolves(undefined) },
		Rooms: { findOneById: sinon.stub().resolves({ _id: 'room' }) },
	},
	'../../hooks/messages/afterSaveMessage': { afterSaveMessage: sinon.stub() },
	'../../settings': { settings: { get: () => false } },
	'../messaging/validateCustomMessageFields': { validateCustomMessageFields: sinon.stub() },
	'../notifyListener': { notifyOnRoomChangedById: sinon.stub() },
	'../uikit/reportInvalidBlocks': { reportInvalidBlocks: sinon.stub() },
});

const user = { _id: 'author', username: 'author' };
const initialReplyTime = new Date('2026-01-01T00:00:00Z');
const laterReplyTime = new Date('2026-01-01T00:01:00Z');
const original = {
	_id: 'parent',
	rid: 'room',
	msg: 'original text',
	u: user,
	tcount: 1,
	tlm: initialReplyTime,
	replies: ['author', 'first-replier'],
};

describe('updateMessage thread metadata', () => {
	beforeEach(() => {
		beforeSave.reset();
		updateOne.reset();
	});

	it('preserves thread metadata changed by a concurrent reply', async () => {
		const stored = { ...original };
		beforeSave.callsFake(async ({ message }) => {
			Object.assign(stored, { tcount: 2, tlm: laterReplyTime, replies: [...original.replies, 'second-replier'] });
			return message;
		});
		updateOne.callsFake(async (_query, update) => Object.assign(stored, update.$set));

		await updateMessage({ _id: 'parent', rid: 'room', msg: 'edited text' }, user, original);

		expect(stored.msg).to.equal('edited text');
		expect(stored.tcount).to.equal(2);
		expect(stored.tlm).to.equal(laterReplyTime);
		expect(stored.replies).to.deep.equal(['author', 'first-replier', 'second-replier']);
	});

	it('does not restore a stale reply count after a concurrent deletion', async () => {
		const stored = { ...original };
		beforeSave.callsFake(async ({ message }) => {
			stored.tcount = 0;
			return message;
		});
		updateOne.callsFake(async (_query, update) => Object.assign(stored, update.$set));

		await updateMessage({ _id: 'parent', rid: 'room', msg: 'edited text' }, user, original);

		expect(stored.msg).to.equal('edited text');
		expect(stored.tcount).to.equal(0);
	});
});
