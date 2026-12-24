import { before, describe, it } from 'node:test';

import { BaseRaw } from '@rocket.chat/models';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { BeforeSaveCannedResponse } from './BeforeSaveCannedResponse';

const createMessage = (msg?: string, extra: any = {}) => ({
	_id: 'msg-id',
	rid: 'GENERAL',
	ts: new Date(),
	u: {
		_id: 'user-id',
		username: 'user',
	},
	_updatedAt: new Date(),
	msg: msg as string,
	...extra,
});

const createRoom = (extra: any = {}) => ({
	_id: 'GENERAL',
	name: 'general',
	...extra,
});

const createUser = (extra: any = {}) => ({
	_id: 'user-id',
	name: 'User Name',
	username: 'user',
	emails: [{ address: 'user@user.com' }],
	...extra,
});

class LivechatVisitorsModel extends BaseRaw<any> {
	findOneEnabledById() {
		return {};
	}
}

class UsersModel extends BaseRaw<any> {
	override async findOneById(): Promise<any> {
		return {
			name: 'John Doe Agent',
		};
	}
}

const db = {
	collection: () => ({}),
};

describe('Omnichannel canned responses', () => {
	before(() => {
		mockModel('LivechatVisitors', new LivechatVisitorsModel(db as unknown as any, 'visitor'));
		mockModel('Users', new UsersModel(db as unknown as any, 'user'));
	});

	it('should do nothing if canned response is disabled', async () => {
		BeforeSaveCannedResponse.enabled = false;

		const canned = new BeforeSaveCannedResponse();

		const message = await canned.replacePlaceholders({
			message: createMessage('{{agent.name}}'),
			room: createRoom({ t: 'l', servedBy: { _id: 'agent' }, v: { _id: 'visitor' } }),
			user: createUser(),
		});

		expect(message).to.have.property('msg', '{{agent.name}}');
	});

	it('should do nothing if not an omnichannel room', async () => {
		BeforeSaveCannedResponse.enabled = true;

		const canned = new BeforeSaveCannedResponse();

		const message = await canned.replacePlaceholders({
			message: createMessage('{{agent.name}}'),
			room: createRoom(),
			user: createUser(),
		});

		expect(message).to.have.property('msg', '{{agent.name}}');
	});

	it('should do nothing if the message is from a visitor', async () => {
		BeforeSaveCannedResponse.enabled = true;

		const canned = new BeforeSaveCannedResponse();

		const message = await canned.replacePlaceholders({
			message: createMessage('{{agent.name}}'),
			room: createRoom({ t: 'l', servedBy: { _id: 'agent' }, v: { _id: 'visitor' } }),
			user: createUser({ token: 'visitor-token' }),
		});

		expect(message).to.have.property('msg', '{{agent.name}}');
	});

	it('should do nothing if room is not served by an agent', async () => {
		BeforeSaveCannedResponse.enabled = true;

		const canned = new BeforeSaveCannedResponse();

		const message = await canned.replacePlaceholders({
			message: createMessage('{{agent.name}}'),
			room: createRoom({ t: 'l', v: { _id: 'visitor' } }),
			user: createUser(),
		});

		expect(message).to.have.property('msg', '{{agent.name}}');
	});

	it('should do nothing for an empty message', async () => {
		BeforeSaveCannedResponse.enabled = true;

		const canned = new BeforeSaveCannedResponse();

		const message = await canned.replacePlaceholders({
			message: createMessage(''),
			room: createRoom({ t: 'l', servedBy: { _id: 'agent' }, v: { _id: 'visitor' } }),
			user: createUser(),
		});

		expect(message).to.have.property('msg', '');
	});

	it('should replace {{agent.name}} without finding the user from DB (sender is the agent of room)', async () => {
		BeforeSaveCannedResponse.enabled = true;

		const usersModel = new UsersModel(db as unknown as any, 'user');
		const spy = sinon.spy(usersModel, 'findOneById');

		mockModel('Users', usersModel);

		const canned = new BeforeSaveCannedResponse();

		const message = await canned.replacePlaceholders({
			message: createMessage('{{agent.name}}'),
			room: createRoom({ t: 'l', servedBy: { _id: 'agent' }, v: { _id: 'visitor' } }),
			user: createUser({ _id: 'agent', name: 'User As Agent' }),
		});

		expect(message).to.have.property('msg', 'User As Agent');
		expect(spy.called).to.be.false;
	});

	it('should replace {{agent.name}} when canned response is enabled', async () => {
		BeforeSaveCannedResponse.enabled = true;

		const usersModel = new UsersModel(db as unknown as any, 'user');
		const spy = sinon.spy(usersModel, 'findOneById');

		mockModel('Users', usersModel);

		const canned = new BeforeSaveCannedResponse();

		const message = await canned.replacePlaceholders({
			message: createMessage('{{agent.name}}'),
			room: createRoom({ t: 'l', servedBy: { _id: 'agent' }, v: { _id: 'visitor' } }),
			user: createUser(),
		});

		expect(message).to.have.property('msg', 'John Doe Agent');
		expect(spy.called).to.be.true;
	});

	it('should insert names containing replacement patterns as they are', async () => {
		BeforeSaveCannedResponse.enabled = true;

		const visitorsModel = new LivechatVisitorsModel(db as unknown as any, 'visitor');
		sinon.stub(visitorsModel, 'findOneEnabledById').returns({ name: 'Ca$&h' });

		mockModel('LivechatVisitors', visitorsModel);

		const canned = new BeforeSaveCannedResponse();

		const message = await canned.replacePlaceholders({
			message: createMessage('Hello {{contact.name}}, I am {{agent.name}}'),
			room: createRoom({ t: 'l', servedBy: { _id: 'agent' }, v: { _id: 'visitor' } }),
			user: createUser({ _id: 'agent', name: 'Pay$$Day' }),
		});

		expect(message).to.have.property('msg', 'Hello Ca$&h, I am Pay$$Day');
	});
});
