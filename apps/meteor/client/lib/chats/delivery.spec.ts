import { createFakeMessage } from '../../../tests/mocks/data';
import { onClientBeforeSendMessage } from '../onClientBeforeSendMessage';
import { sdk } from '../SDKClient';
import { messageDelivery } from './delivery';

jest.mock('../e2ee', () => ({ e2e: { getInstanceToSend: jest.fn() } }));
jest.mock('../SDKClient', () => ({ sdk: { rest: { post: jest.fn() } } }));

const message = createFakeMessage({ msg: 'hello', e2e: 'pending' });

it('prepares the message with what the client registered, without the state that only the client knows', async () => {
	const off = onClientBeforeSendMessage.use(async (message) => ({ ...message, msg: 'encrypted' }));

	const prepared = await messageDelivery.prepare(message);
	off();

	expect(prepared).toMatchObject({ _id: message._id, msg: 'encrypted' });
	expect(prepared).not.toHaveProperty('e2e');
});

it('returns the message that the server stored', async () => {
	jest.mocked(sdk.rest.post).mockResolvedValue({ message: { _id: 'stored' } } as never);

	await expect(messageDelivery.send(message, ['url'])).resolves.toEqual({ _id: 'stored' });
	expect(sdk.rest.post).toHaveBeenCalledWith('/v1/chat.sendMessage', { message, previewUrls: ['url'] });
});
