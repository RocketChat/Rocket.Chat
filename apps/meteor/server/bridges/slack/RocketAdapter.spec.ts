import RocketAdapter from './RocketAdapter';

const mockFindOneByImportId = jest.fn();

jest.mock('@rocket.chat/models', () => ({
	Users: { findOneByImportId: (...args: unknown[]) => mockFindOneByImportId(...args) },
	Messages: {},
	Rooms: {},
}));
jest.mock('../../lib/auth/createUser', () => ({ createUser: jest.fn() }));
jest.mock('../../lib/auth/triggerPostUserCreated', () => ({ triggerPostUserCreated: jest.fn() }));
jest.mock('./logger', () => ({ rocketLogger: { debug: jest.fn(), error: jest.fn() } }));
jest.mock('../../lib/callbacks', () => ({ callbacks: {} }));
jest.mock('../../lib/messages/sendMessage', () => ({ sendMessage: jest.fn() }));
jest.mock('../../lib/rooms/createRoom', () => ({ createRoom: jest.fn() }));
jest.mock('../../lib/users/setUserAvatar', () => ({ setUserAvatar: jest.fn() }));
jest.mock('../../lib/utils/getURL', () => ({ getWorkspaceURL: jest.fn() }));
jest.mock('../../settings', () => ({ settings: { get: jest.fn() } }));

const usernames: Record<string, string> = { U1: 'bob', U2: 'alice' };

describe('RocketAdapter.convertSlackMsgTxtToRocketTxtFormat', () => {
	beforeEach(() => {
		mockFindOneByImportId.mockReset();
		mockFindOneByImportId.mockImplementation(async (id: string) => (usernames[id] ? { username: usernames[id] } : undefined));
	});

	it('replaces each mention with the Rocket.Chat username, whether the user is cached or not', async () => {
		const adapter = new RocketAdapter({});
		adapter.addUser = jest.fn();

		expect(await adapter.convertSlackMsgTxtToRocketTxtFormat('hi <@U1> and <@U2>')).toBe('hi @bob and @alice');
		expect(await adapter.convertSlackMsgTxtToRocketTxtFormat('hi <@U1> again <@U1>')).toBe('hi @bob again @bob');
	});

	it('replaces a labelled mention without swallowing the text after it', async () => {
		const adapter = new RocketAdapter({});
		adapter.addUser = jest.fn();

		expect(await adapter.convertSlackMsgTxtToRocketTxtFormat('hi <@U1|bob> in <#C1|general>')).toBe('hi @bob in <#C1|general>');
	});

	it('keeps a mention whose user cannot be found or added', async () => {
		const adapter = new RocketAdapter({});
		adapter.addUser = jest.fn();

		expect(await adapter.convertSlackMsgTxtToRocketTxtFormat('hi <@U9>')).toBe('hi <@U9>');
		expect(adapter.addUser).toHaveBeenCalledWith('U9');

		adapter.addUser = jest.fn().mockRejectedValue(new Error('error-invalid-domain'));
		expect(await adapter.convertSlackMsgTxtToRocketTxtFormat('hi <@U9> and <@U1>')).toBe('hi <@U9> and @bob');
	});
});
