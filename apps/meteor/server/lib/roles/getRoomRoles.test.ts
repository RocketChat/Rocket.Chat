import { before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const settingsGet = sinon.stub();
const rolesFind = sinon.stub();
const findByRoomIdAndRoles = sinon.stub();
const findByIds = sinon.stub();
const findOneById = sinon.stub();

const cursorOf = <T>(docs: T[]) => ({ toArray: sinon.stub().resolves(docs) });

let getRoomRoles: typeof import('./getRoomRoles').getRoomRoles;

before(async () => {
	mock.module('../../settings', { exports: { settings: { get: settingsGet } } });
	({ getRoomRoles } = await import('./getRoomRoles'));
});

describe('getRoomRoles', () => {
	before(() => {
		mockModel('Roles', { find: rolesFind });
		mockModel('Subscriptions', { findByRoomIdAndRoles });
		mockModel('Users', { findByIds, findOneById });
	});

	beforeEach(() => {
		settingsGet.reset();
		rolesFind.reset();
		findByRoomIdAndRoles.reset();
		findByIds.reset();
		findOneById.reset();

		rolesFind.returns(cursorOf([{ _id: 'owner' }, { _id: 'moderator' }]));
	});

	it('returns the role holders without querying users when real names are not shown', async () => {
		settingsGet.withArgs('UI_Use_Real_Name').returns(false);
		const subscriptions = [{ rid: 'room', u: { _id: 'u1', username: 'alice' }, roles: ['owner'] }];
		findByRoomIdAndRoles.returns(cursorOf(subscriptions));

		expect(await getRoomRoles('room')).to.deep.equal(subscriptions);
		expect(findByIds.called).to.be.false;
		expect(findOneById.called).to.be.false;
	});

	it('fills every role holder name from a single users query, keeping the subscription order', async () => {
		settingsGet.withArgs('UI_Use_Real_Name').returns(true);
		findByRoomIdAndRoles.returns(
			cursorOf([
				{ rid: 'room', u: { _id: 'u1', username: 'alice' }, roles: ['owner'] },
				{ rid: 'room', u: { _id: 'u2', username: 'bob' }, roles: ['moderator'] },
				{ rid: 'room', u: { _id: 'u3', username: 'carol' }, roles: ['owner', 'moderator'] },
			]),
		);
		findByIds.returns(
			cursorOf([
				{ _id: 'u3', name: 'Carol C' },
				{ _id: 'u1', name: 'Alice A' },
				{ _id: 'u2', name: 'Bob B' },
			]),
		);

		const result = await getRoomRoles('room');

		expect(findByIds.calledOnce).to.be.true;
		expect(findByIds.firstCall.args[0]).to.deep.equal(['u1', 'u2', 'u3']);
		expect(findByIds.firstCall.args[1]).to.deep.equal({ projection: { name: 1 } });
		expect(findOneById.called).to.be.false;
		expect(result.map(({ u }) => [u.username, u.name])).to.deep.equal([
			['alice', 'Alice A'],
			['bob', 'Bob B'],
			['carol', 'Carol C'],
		]);
	});

	it('leaves the name unset for a role holder whose user no longer exists', async () => {
		settingsGet.withArgs('UI_Use_Real_Name').returns(true);
		findByRoomIdAndRoles.returns(
			cursorOf([
				{ rid: 'room', u: { _id: 'u1', username: 'alice' }, roles: ['owner'] },
				{ rid: 'room', u: { _id: 'gone', username: 'ghost' }, roles: ['moderator'] },
			]),
		);
		findByIds.returns(cursorOf([{ _id: 'u1', name: 'Alice A' }]));

		const result = await getRoomRoles('room');

		expect(result[0].u.name).to.equal('Alice A');
		expect(result[1].u.name).to.be.undefined;
	});

	it('does not query users when the room has no role holders', async () => {
		settingsGet.withArgs('UI_Use_Real_Name').returns(true);
		findByRoomIdAndRoles.returns(cursorOf([]));

		expect(await getRoomRoles('room')).to.deep.equal([]);
		expect(findByIds.called).to.be.false;
		expect(findOneById.called).to.be.false;
	});
});
