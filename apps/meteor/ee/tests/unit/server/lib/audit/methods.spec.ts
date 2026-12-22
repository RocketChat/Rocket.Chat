import type { IMessage } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import { describe, it } from 'mocha';
import p from 'proxyquire';
import sinon from 'sinon';

const storedMessage = () => ({
	_id: 'msg1',
	rid: 'room1',
	msg: 'hello',
	ts: new Date(),
	u: { _id: 'author', username: 'alice', name: 'Alice', emails: [{ address: 'alice@example.com', verified: true }] },
});

const methods: Record<string, (params: Record<string, unknown>) => Promise<IMessage[]>> = {};

p.noCallThru().load('../../../../../server/lib/audit/methods', {
	'@rocket.chat/models': {
		Users: {},
		Rooms: { findOne: sinon.stub().resolves({ _id: 'room1', name: 'general' }) },
		LivechatRooms: { findByVisitorIdAndAgentId: sinon.stub().returns({ toArray: async () => [{ _id: 'room1' }] }) },
		Messages: { find: () => ({ toArray: async () => [storedMessage()] }) },
		AuditLog: { insertOne: sinon.stub().resolves() },
	},
	'meteor/check': { check: sinon.stub() },
	'meteor/ddp-rate-limiter': { DDPRateLimiter: { addRule: sinon.stub() } },
	'meteor/meteor': {
		Meteor: {
			Error,
			methods: (registered: typeof methods) => Object.assign(methods, registered),
			userAsync: async () => ({ _id: 'auditor', username: 'auditor' }),
		},
	},
	'../../../../app/authorization/server/functions/hasPermission': { hasPermissionAsync: sinon.stub().resolves(true) },
	'../../../../server/lib/callbacks': { callbacks: { run: sinon.stub() } },
	'../../../../server/lib/i18n': { i18n: { t: (key: string) => key } },
	'../../../../app/statistics/server': { updateCounter: sinon.stub() },
});

const params = { startDate: new Date(0), endDate: new Date(), users: [], msg: '', type: '' };

describe('audit methods', () => {
	it('should return only the public identity of message authors', async () => {
		const [message] = await methods.auditGetMessages({ ...params, rid: 'room1' });

		expect(message.u).to.deep.equal({ _id: 'author', username: 'alice', name: 'Alice' });
	});

	it('should return only the public identity of omnichannel message authors', async () => {
		const [message] = await methods.auditGetOmnichannelMessages({ ...params, visitor: 'visitor', agent: 'agent' });

		expect(message.u).to.deep.equal({ _id: 'author', username: 'alice', name: 'Alice' });
	});
});
