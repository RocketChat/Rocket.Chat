import { createFakeMessage } from '../../../../tests/mocks/data';
import { roomCoordinator } from '../../rooms/roomCoordinator';
import type { ChatAPI } from '../ChatAPI';
import { replyBroadcast } from './replyBroadcast';

jest.mock('../../rooms/roomCoordinator', () => ({
	roomCoordinator: {
		openRouteLink: jest.fn(),
	},
}));

const mockedOpenRouteLink = jest.mocked(roomCoordinator.openRouteLink);
const getSearchParameters = jest.fn();
const chat = { services: { router: { getSearchParameters } } } as unknown as ChatAPI;

const messageAuthor = {
	_id: 'author-user-id',
	username: 'authoruser',
	name: 'Author User',
};

const message = createFakeMessage({
	_id: 'reply-message-id',
	u: messageAuthor,
});

afterEach(() => {
	jest.clearAllMocks();
});

describe('replyBroadcast', () => {
	it('should not carry over the msg search parameter when opening a direct message', async () => {
		getSearchParameters.mockReturnValue({
			msg: 'stale-message-id',
			layout: 'embedded',
		});

		await replyBroadcast(chat, message);

		expect(getSearchParameters).toHaveBeenCalled();
		expect(mockedOpenRouteLink).toHaveBeenCalledWith(
			'd',
			{ name: messageAuthor.username },
			{
				layout: 'embedded',
				reply: 'reply-message-id',
			},
		);

		const searchParams = mockedOpenRouteLink.mock.calls[0]?.[2];
		expect(searchParams).not.toHaveProperty('msg');
	});
});
