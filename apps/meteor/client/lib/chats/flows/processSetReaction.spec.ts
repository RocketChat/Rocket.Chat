import { createFakeMessage } from '../../../../tests/mocks/data';
import { sdk } from '../../SDKClient';
import type { ChatAPI } from '../ChatAPI';
import { processSetReaction } from './processSetReaction';

jest.mock('../../SDKClient', () => ({ sdk: { rest: { post: jest.fn() } } }));
jest.mock('../../emoji', () => ({ emoji: { list: { ':smile:': {} } } }));
jest.mock('../../rooms/roomCoordinator', () => ({ roomCoordinator: { readOnly: jest.fn() } }));
jest.mock('../../toast', () => ({ dispatchToastMessage: jest.fn() }));
jest.mock('../../user', () => ({ getUser: jest.fn(), getUserId: jest.fn() }));
jest.mock('../../../stores', () => ({ Messages: { state: {} }, Rooms: { state: {} }, Subscriptions: { state: {} } }));

const mockedPost = jest.mocked(sdk.rest.post);

const createChat = () => {
	const clear = jest.fn();

	const chat = {
		composer: { clear },
		data: { findLastMessage: jest.fn().mockResolvedValue(createFakeMessage({ _id: 'last-message' })) },
	} as unknown as ChatAPI;

	return { chat, clear };
};

afterEach(() => {
	jest.clearAllMocks();
});

describe('processSetReaction', () => {
	it.each([
		['alone', '+:smile:'],
		['surrounded by blank space', '  +:smile:\n'],
	])('should react to the last message when the reaction is %s', async (_, msg) => {
		const { chat, clear } = createChat();

		await expect(processSetReaction(chat, { msg })).resolves.toBe(true);

		expect(clear).toHaveBeenCalledTimes(1);
		expect(mockedPost).toHaveBeenCalledTimes(1);
		expect(mockedPost).toHaveBeenCalledWith('/v1/chat.react', { emoji: ':smile:', messageId: 'last-message' });
	});

	it.each([
		['first', '+:smile:\nSee you at 5 pm'],
		['middle', 'Meeting notes\n+:smile:\nSee you at 5 pm'],
		['last', 'Meeting notes\n+:smile:'],
	])('should leave a message with other lines to be sent when the reaction is on the %s line', async (_, msg) => {
		const { chat, clear } = createChat();

		await expect(processSetReaction(chat, { msg })).resolves.toBe(false);

		expect(clear).not.toHaveBeenCalled();
		expect(mockedPost).not.toHaveBeenCalled();
	});
});
