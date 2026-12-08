import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'expect';
import { fn } from 'jest-mock';

import { requireFresh } from '../../../tests/mocks/utils/requireFresh';

const mockFindOneByImportId = fn(async (id: string) => (usernames[id] ? { username: usernames[id] } : undefined));

const usernames: Record<string, string> = { U1: 'bob', U2: 'alice' };

let RocketAdapter: typeof import('./RocketAdapter').default;

describe('RocketAdapter.convertSlackMsgTxtToRocketTxtFormat', () => {
	before(() => {
		mockModel('Users', { findOneByImportId: mockFindOneByImportId });
		mock.module('../../lib/auth/createUser', { exports: { createUser: fn() } });
		mock.module('../../lib/auth/triggerPostUserCreated', { exports: { triggerPostUserCreated: fn() } });
		mock.module('./logger', { exports: { rocketLogger: { debug: fn(), error: fn() } } });
		mock.module('../../lib/callbacks', { exports: { callbacks: {} } });
		mock.module('../../lib/messages/sendMessage', { exports: { sendMessage: fn() } });
		mock.module('../../lib/rooms/createRoom', { exports: { createRoom: fn() } });
		mock.module('../../lib/users/setUserAvatar', { exports: { setUserAvatar: fn() } });
		mock.module('../../lib/utils/getURL', { exports: { getWorkspaceURL: fn() } });
		mock.module('../../settings', { exports: { settings: { get: fn() } } });
		RocketAdapter = requireFresh<typeof import('./RocketAdapter')>(require, './RocketAdapter').default;
	});
	after(() => mock.restoreAll());

	beforeEach(() => {
		mockFindOneByImportId.mockClear();
	});

	it('replaces each mention with the Rocket.Chat username, whether the user is cached or not', async () => {
		const adapter = new RocketAdapter({});
		adapter.addUser = fn(async () => undefined);

		expect(await adapter.convertSlackMsgTxtToRocketTxtFormat('hi <@U1> and <@U2>')).toBe('hi @bob and @alice');
		expect(await adapter.convertSlackMsgTxtToRocketTxtFormat('hi <@U1> again <@U1>')).toBe('hi @bob again @bob');
	});

	it('replaces a labelled mention without swallowing the text after it', async () => {
		const adapter = new RocketAdapter({});
		adapter.addUser = fn(async () => undefined);

		expect(await adapter.convertSlackMsgTxtToRocketTxtFormat('hi <@U1|bob> in <#C1|general>')).toBe('hi @bob in <#C1|general>');
	});

	it('keeps a mention whose user cannot be found or added', async () => {
		const adapter = new RocketAdapter({});
		adapter.addUser = fn(async () => undefined);

		expect(await adapter.convertSlackMsgTxtToRocketTxtFormat('hi <@U9>')).toBe('hi <@U9>');
		expect(adapter.addUser).toHaveBeenCalledWith('U9');

		adapter.addUser = fn(async () => {
			throw new Error('error-invalid-domain');
		});
		expect(await adapter.convertSlackMsgTxtToRocketTxtFormat('hi <@U9> and <@U1>')).toBe('hi <@U9> and @bob');
	});
});
