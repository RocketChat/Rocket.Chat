import { createFakeMessage } from '../../../../tests/mocks/data';
import type { ChatAPI } from '../ChatAPI';
import { processMessageEditing } from './processMessageEditing';

const message = createFakeMessage({ msg: '', attachments: [{ title: 'a file' }] });

const createChat = (assertCanSend: () => void) => {
	const updateMessage = jest.fn();
	const clear = jest.fn();
	const chat = {
		composer: { clear },
		currentEditingMessage: { getMID: () => message._id, finish: jest.fn() },
		data: { updateMessage },
		delivery: { assertCanSend },
	} as unknown as ChatAPI;
	return { chat, updateMessage, clear };
};

it('saves an edit that only removes the text of a file', async () => {
	const { chat, updateMessage } = createChat(() => undefined);

	await expect(processMessageEditing(chat, message)).resolves.toBe(true);
	expect(updateMessage).toHaveBeenCalledWith(message, undefined);
});

it('saves nothing and keeps the composer in a room whose encryption is not supported', async () => {
	const { chat, updateMessage, clear } = createChat(() => {
		throw new Error('unsupported');
	});

	await expect(processMessageEditing(chat, message)).rejects.toThrow('unsupported');
	expect(updateMessage).not.toHaveBeenCalled();
	expect(clear).not.toHaveBeenCalled();
});

it('leaves a message without text and files to be deleted, whatever the room', async () => {
	const { chat } = createChat(() => {
		throw new Error('unsupported');
	});

	await expect(processMessageEditing(chat, { ...message, attachments: [] })).resolves.toBe(false);
});
