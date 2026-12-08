import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../tests/mocks/utils/requireFresh';

const mockFindOneByImportId = sinon.stub().callsFake(async (id: string) => (usernames[id] ? { username: usernames[id] } : undefined));

const usernames: Record<string, string> = { U1: 'bob', U2: 'alice' };

let RocketAdapter: typeof import('./RocketAdapter').default;

describe('RocketAdapter.convertSlackMsgTxtToRocketTxtFormat', () => {
	before(() => {
		mockModel('Users', { findOneByImportId: mockFindOneByImportId });
		mock.module('../../lib/auth/createUser', { exports: { createUser: sinon.stub() } });
		mock.module('../../lib/auth/triggerPostUserCreated', { exports: { triggerPostUserCreated: sinon.stub() } });
		mock.module('./logger', { exports: { rocketLogger: { debug: sinon.stub(), error: sinon.stub() } } });
		mock.module('../../lib/callbacks', { exports: { callbacks: {} } });
		mock.module('../../lib/messages/sendMessage', { exports: { sendMessage: sinon.stub() } });
		mock.module('../../lib/rooms/createRoom', { exports: { createRoom: sinon.stub() } });
		mock.module('../../lib/users/setUserAvatar', { exports: { setUserAvatar: sinon.stub() } });
		mock.module('../../lib/utils/getURL', { exports: { getWorkspaceURL: sinon.stub() } });
		mock.module('../../settings', { exports: { settings: { get: sinon.stub() } } });
		RocketAdapter = requireFresh<typeof import('./RocketAdapter')>(require, './RocketAdapter').default;
	});
	after(() => mock.restoreAll());

	beforeEach(() => {
		mockFindOneByImportId.resetHistory();
	});

	it('replaces each mention with the Rocket.Chat username, whether the user is cached or not', async () => {
		const adapter = new RocketAdapter({});
		adapter.addUser = sinon.stub().resolves(undefined);

		expect(await adapter.convertSlackMsgTxtToRocketTxtFormat('hi <@U1> and <@U2>')).to.equal('hi @bob and @alice');
		expect(await adapter.convertSlackMsgTxtToRocketTxtFormat('hi <@U1> again <@U1>')).to.equal('hi @bob again @bob');
	});

	it('replaces a labelled mention without swallowing the text after it', async () => {
		const adapter = new RocketAdapter({});
		adapter.addUser = sinon.stub().resolves(undefined);

		expect(await adapter.convertSlackMsgTxtToRocketTxtFormat('hi <@U1|bob> in <#C1|general>')).to.equal('hi @bob in <#C1|general>');
	});

	it('keeps a mention whose user cannot be found or added', async () => {
		const adapter = new RocketAdapter({});
		const addUser = sinon.stub().resolves(undefined);
		adapter.addUser = addUser;

		expect(await adapter.convertSlackMsgTxtToRocketTxtFormat('hi <@U9>')).to.equal('hi <@U9>');
		sinon.assert.calledWithExactly(addUser, 'U9');

		adapter.addUser = sinon.stub().rejects(new Error('error-invalid-domain'));
		expect(await adapter.convertSlackMsgTxtToRocketTxtFormat('hi <@U9> and <@U1>')).to.equal('hi <@U9> and @bob');
	});
});
