import { describe, it } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import { expect } from 'chai';
import proxyquire from 'proxyquire';
import sinon from 'sinon';

const storedMessage = () => ({
	_id: 'msg1',
	rid: 'room1',
	msg: 'hello',
	ts: new Date(),
	u: { _id: 'author', username: 'alice', name: 'Alice', emails: [{ address: 'alice@example.com', verified: true }] },
});

const { auditGetMessagesMethod, auditGetOmnichannelMessagesMethod } = proxyquire.noCallThru().load('./functions', {
	'@rocket.chat/core-services': { ClientSafeError },
	'@rocket.chat/models': {
		Users: { findOneById: sinon.stub().resolves({ _id: 'auditor', username: 'auditor' }) },
		Rooms: { findOne: sinon.stub().resolves({ _id: 'room1', name: 'general' }) },
		LivechatRooms: { findByVisitorIdAndAgentId: sinon.stub().returns({ toArray: async () => [{ _id: 'room1' }] }) },
		Messages: { find: () => ({ toArray: async () => [storedMessage()] }) },
		AuditLog: { insertOne: sinon.stub().resolves() },
	},
	'../../../../server/lib/authorization/hasPermission': { hasPermissionAsync: sinon.stub().resolves(true) },
	'../../../../server/lib/callbacks': { callbacks: { run: sinon.stub() } },
	'../../../../server/lib/i18n': { i18n: { t: (key: string) => key } },
	'../../../../server/lib/statistics': { updateCounter: sinon.stub() },
});

const params = { startDate: new Date(0), endDate: new Date(), users: [], msg: '', type: '' };

describe('audit functions', () => {
	it('should return only the public identity of message authors', async () => {
		const [message] = await auditGetMessagesMethod('auditor', { ...params, rid: 'room1' });

		expect(message.u).to.deep.equal({ _id: 'author', username: 'alice', name: 'Alice' });
	});

	it('should return only the public identity of omnichannel message authors', async () => {
		const [message] = await auditGetOmnichannelMessagesMethod('auditor', { ...params, visitor: 'visitor', agent: 'agent' });

		expect(message.u).to.deep.equal({ _id: 'author', username: 'alice', name: 'Alice' });
	});
});
