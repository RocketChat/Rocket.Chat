import type { IUser } from '@rocket.chat/core-typings';

import { createFakeMessage } from '../../../../tests/mocks/data';
import { Messages, Rooms } from '../../../stores';
import { onClientMessageReceived } from '../../onClientMessageReceived';
import { settings } from '../../settings';
import { dispatchToastMessage } from '../../toast';
import { getUser, getUserId } from '../../user';
import type { ChatAPI } from '../ChatAPI';
import { afterSendMessageCallback } from './afterSendMessageCallback';
import { processMessageEditing } from './processMessageEditing';
import { processMessageUploads } from './processMessageUploads';
import { processSetReaction } from './processSetReaction';
import { processSlashCommand } from './processSlashCommand';
import { processTooLongMessage } from './processTooLongMessage';
import { sendMessage } from './sendMessage';

jest.mock('../../SDKClient', () => ({ sdk: {} }));
jest.mock('../../onClientMessageReceived', () => ({ onClientMessageReceived: jest.fn() }));
jest.mock('../../toast', () => ({ dispatchToastMessage: jest.fn() }));
jest.mock('../../user', () => ({ getUser: jest.fn(), getUserId: jest.fn() }));
jest.mock('../../settings', () => ({ settings: { peek: jest.fn() } }));
jest.mock('../../utils/threadMessageUtils', () => ({ upsertThreadMessageInCache: jest.fn() }));
jest.mock('../../../stores', () => ({
	Messages: { state: { get: jest.fn(), some: jest.fn(() => false), store: jest.fn(), update: jest.fn() } },
	Rooms: { state: { get: jest.fn() } },
}));
jest.mock('./afterSendMessageCallback', () => ({ afterSendMessageCallback: jest.fn() }));
jest.mock('./processMessageEditing', () => ({ processMessageEditing: jest.fn() }));
jest.mock('./processMessageUploads', () => ({ processMessageUploads: jest.fn() }));
jest.mock('./processSetReaction', () => ({ processSetReaction: jest.fn() }));
jest.mock('./processSlashCommand', () => ({ processSlashCommand: jest.fn() }));
jest.mock('./processTooLongMessage', () => ({ processTooLongMessage: jest.fn() }));

const { processTooLongMessage: actualProcessTooLongMessage } =
	jest.requireActual<typeof import('./processTooLongMessage')>('./processTooLongMessage');

const delivery = { assertCanSend: jest.fn(), prepare: jest.fn(), send: jest.fn() };
const mockedSettingsPeek = jest.mocked(settings.peek);
const mockedOnClientMessageReceived = jest.mocked(onClientMessageReceived);
const mockedDispatchToastMessage = jest.mocked(dispatchToastMessage);
const mockedGetUser = jest.mocked(getUser);
const mockedGetUserId = jest.mocked(getUserId);
const mockedStoreMessage = jest.mocked(Messages.state.store);
const mockedGetMessage = jest.mocked(Messages.state.get);
const mockedGetRoom = jest.mocked(Rooms.state.get);
const mockedProcessSetReaction = jest.mocked(processSetReaction);
const mockedProcessTooLongMessage = jest.mocked(processTooLongMessage);
const mockedProcessSlashCommand = jest.mocked(processSlashCommand);
const mockedProcessMessageUploads = jest.mocked(processMessageUploads);
const mockedAfterSendMessageCallback = jest.mocked(afterSendMessageCallback);
const mockedProcessMessageEditing = jest.mocked(processMessageEditing);

const createChat = () => {
	let composerText = '';
	const clear = jest.fn(() => {
		composerText = '';
	});
	const setText = jest.fn((nextText: string) => {
		composerText = nextText;
	});
	const dismissAllQuotedMessages = jest.fn();
	const dismissQuotedMessage = jest.fn();
	const getQuotedMessages = jest.fn(() => [] as ReturnType<typeof createFakeMessage>[]);

	const chat = {
		composer: {
			clear,
			setText,
			get text() {
				return composerText;
			},
			dismissAllQuotedMessages,
			dismissQuotedMessage,
			uploads: { get: () => [] },
			quotedMessages: { get: getQuotedMessages },
		},
		delivery,
		currentEditingMessage: { getMID: () => undefined },
		readStateManager: { clearUnreadMark: jest.fn() },
		data: {
			isSubscribedToRoom: jest.fn().mockResolvedValue(true),
			joinRoom: jest.fn(),
			composeMessage: jest.fn().mockResolvedValue(createFakeMessage({ msg: 'hello' })),
			findMessageByID: jest.fn(),
		},
	} as unknown as ChatAPI;

	return { chat, clear, setText, dismissAllQuotedMessages, dismissQuotedMessage, getQuotedMessages };
};

beforeEach(() => {
	mockedSettingsPeek.mockReset();
	delivery.send.mockResolvedValue(createFakeMessage({ msg: 'hello' }));
	mockedProcessSetReaction.mockResolvedValue(false);
	mockedProcessTooLongMessage.mockResolvedValue(false);
	mockedProcessSlashCommand.mockResolvedValue(false);
	mockedProcessMessageUploads.mockResolvedValue(false);
	mockedProcessMessageEditing.mockResolvedValue(false);
	delivery.prepare.mockImplementation(async (message) => message);
	mockedOnClientMessageReceived.mockImplementation(async (message) => message);
	mockedGetUserId.mockReturnValue('john.doe');
	mockedGetUser.mockReturnValue({ _id: 'john.doe', username: 'john.doe', name: 'John Doe' } as IUser);
	mockedGetMessage.mockReturnValue(undefined);
	mockedGetRoom.mockReturnValue(undefined);
});

afterEach(() => {
	jest.clearAllMocks();
});

// The realtime composer relies on the flows owning the clear: it reads the text and hands it to
// `onSend` without emptying the box itself, so a send that fails before committing must leave the
// composer untouched for the user to retry.
describe('sendMessage', () => {
	it('should clear the composer once the message is committed, before the optimistic insert and the request', async () => {
		const { chat, clear } = createChat();

		await sendMessage(chat, { text: 'hello' });

		expect(clear).toHaveBeenCalledTimes(1);

		const [clearOrder] = clear.mock.invocationCallOrder;
		const [optimisticOrder] = mockedStoreMessage.mock.invocationCallOrder;
		const [postOrder] = delivery.send.mock.invocationCallOrder;

		expect(clearOrder).toBeLessThan(optimisticOrder);
		expect(optimisticOrder).toBeLessThan(postOrder);
	});

	it('should clear the composer on the upload path', async () => {
		const { chat, clear } = createChat();
		mockedProcessMessageUploads.mockResolvedValue(true);

		await sendMessage(chat, { text: 'hello' });

		expect(clear).toHaveBeenCalledTimes(1);
		expect(delivery.send).not.toHaveBeenCalled();
	});

	it('should leave the composer intact when the flow fails before committing', async () => {
		const { chat, clear } = createChat();
		delivery.prepare.mockRejectedValue(new Error('encryption failed'));

		await sendMessage(chat, { text: 'hello' });

		expect(clear).not.toHaveBeenCalled();
		expect(delivery.send).not.toHaveBeenCalled();
		expect(mockedDispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: expect.any(Error) });
	});

	it('should send nothing, not even a command or a long text, to a room whose encryption is not supported', async () => {
		const { chat, clear } = createChat();
		delivery.assertCanSend.mockImplementationOnce(() => {
			throw new Error('unsupported');
		});

		await sendMessage(chat, { text: '/shrug hello', isSlashCommandAllowed: true });

		expect(mockedProcessSlashCommand).not.toHaveBeenCalled();
		expect(mockedProcessTooLongMessage).not.toHaveBeenCalled();
		expect(delivery.send).not.toHaveBeenCalled();
		expect(clear).not.toHaveBeenCalled();
		expect(mockedDispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: expect.any(Error) });
	});

	it('should preserve draft text and pending quotes when delivery.assertCanSend throws', async () => {
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'pending quote' });
		let quoted = [pendingQuote];
		const { chat, clear, dismissAllQuotedMessages, dismissQuotedMessage, getQuotedMessages } = createChat();
		getQuotedMessages.mockImplementation(() => quoted);
		dismissAllQuotedMessages.mockImplementation(async () => {
			quoted = [];
		});
		delivery.assertCanSend.mockImplementationOnce(() => {
			throw new Error('unsupported');
		});
		chat.composer?.setText('unsent draft');

		await sendMessage(chat, { text: chat.composer?.text ?? '' });

		expect(clear).not.toHaveBeenCalled();
		expect(chat.composer?.text).toBe('unsent draft');
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(dismissQuotedMessage).not.toHaveBeenCalled();
		expect(chat.composer?.quotedMessages.get()).toEqual([pendingQuote]);
		expect(delivery.send).not.toHaveBeenCalled();
		expect(mockedDispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: expect.any(Error) });
	});

	it('should treat an edit emptied of its text as emptied, whatever uploads wait in the composer', async () => {
		const original = createFakeMessage({ msg: 'hello' });
		const processEditing = jest.fn().mockResolvedValue(true);
		const chat = {
			composer: { uploads: { get: () => [{ id: 'file-1' }] } },
			currentEditingMessage: { getMID: () => original._id, stop: jest.fn() },
			readStateManager: { clearUnreadMark: jest.fn() },
			data: {
				isSubscribedToRoom: jest.fn().mockResolvedValue(true),
				composeMessage: jest.fn(),
				findMessageByID: jest.fn().mockResolvedValue(original),
			},
			flows: { processMessageEditing: processEditing },
		} as unknown as ChatAPI;

		await sendMessage(chat, { text: '' });

		expect(chat.data.composeMessage).not.toHaveBeenCalled();
		expect(processEditing).toHaveBeenCalledWith({ ...original, msg: '' }, undefined);
	});

	it('should leave the composer to the sub-flow that owns it', async () => {
		const { chat, clear } = createChat();
		mockedProcessSlashCommand.mockResolvedValue(true);

		await sendMessage(chat, { text: '/help', isSlashCommandAllowed: true });

		expect(clear).not.toHaveBeenCalled();
		expect(delivery.send).not.toHaveBeenCalled();
	});

	it('should pass pending quoted messages to composeMessage and dismiss them when sending a new message', async () => {
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'quoted message' });
		const { chat, dismissAllQuotedMessages, getQuotedMessages } = createChat();
		getQuotedMessages.mockReturnValue([pendingQuote]);

		await sendMessage(chat, { text: 'hello' });

		expect(chat.data.composeMessage).toHaveBeenCalledWith(
			'hello',
			expect.objectContaining({ quotedMessages: [pendingQuote], originalMessage: null }),
		);
		expect(dismissAllQuotedMessages).toHaveBeenCalledTimes(1);
		expect(delivery.send).toHaveBeenCalledTimes(1);
	});

	it('should edit an existing message without dismissing quotes when no quote is pending', async () => {
		const original = createFakeMessage({ _id: 'edit-id', msg: 'original message' });
		const { chat, dismissAllQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockReturnValue(original._id);
		jest.mocked(chat.data.findMessageByID).mockResolvedValue(original);
		jest.mocked(chat.data.composeMessage).mockResolvedValue(createFakeMessage({ _id: original._id, msg: 'edited message' }));
		mockedProcessMessageEditing.mockResolvedValue(true);

		await sendMessage(chat, { text: 'edited message' });

		expect(chat.data.composeMessage).toHaveBeenCalledWith(
			'edited message',
			expect.objectContaining({ quotedMessages: [], originalMessage: original }),
		);
		expect(mockedProcessMessageEditing).toHaveBeenCalledWith(
			chat,
			expect.objectContaining({ _id: original._id, msg: 'edited message' }),
			undefined,
		);
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(delivery.send).not.toHaveBeenCalled();
	});

	it('should not pass pending quoted messages to composeMessage while editing an existing message', async () => {
		const original = createFakeMessage({ _id: 'edit-id', msg: 'original message' });
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'pending quote' });
		const { chat, getQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockReturnValue(original._id);
		getQuotedMessages.mockReturnValue([pendingQuote]);
		jest.mocked(chat.data.findMessageByID).mockResolvedValue(original);
		jest.mocked(chat.data.composeMessage).mockResolvedValue(createFakeMessage({ _id: original._id, msg: 'edited message' }));
		mockedProcessMessageEditing.mockResolvedValue(true);

		await sendMessage(chat, { text: 'edited message' });

		expect(chat.data.composeMessage).toHaveBeenCalledWith(
			'edited message',
			expect.objectContaining({ quotedMessages: [], originalMessage: original }),
		);
		expect(mockedProcessMessageEditing).toHaveBeenCalledWith(
			chat,
			expect.objectContaining({ _id: original._id, msg: 'edited message' }),
			undefined,
		);
		expect(delivery.send).not.toHaveBeenCalled();
	});

	it('should preserve pending quoted messages in the composer after editing an existing message', async () => {
		const original = createFakeMessage({ _id: 'edit-id', msg: 'original message' });
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'pending quote' });
		let quoted = [pendingQuote];
		const { chat, dismissAllQuotedMessages, getQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockReturnValue(original._id);
		getQuotedMessages.mockImplementation(() => quoted);
		dismissAllQuotedMessages.mockImplementation(async () => {
			quoted = [];
		});
		jest.mocked(chat.data.findMessageByID).mockResolvedValue(original);
		jest.mocked(chat.data.composeMessage).mockResolvedValue(createFakeMessage({ _id: original._id, msg: 'edited message' }));
		mockedProcessMessageEditing.mockResolvedValue(true);

		await sendMessage(chat, { text: 'edited message' });

		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(chat.composer?.quotedMessages.get()).toEqual([pendingQuote]);
	});

	it('should include the preserved pending quote when sending a new message after editing finishes', async () => {
		const original = createFakeMessage({ _id: 'edit-id', msg: 'original message' });
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'pending quote' });
		let mid: string | undefined = original._id;
		let quoted = [pendingQuote];
		const { chat, dismissAllQuotedMessages, getQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockImplementation(() => mid);
		getQuotedMessages.mockImplementation(() => quoted);
		dismissAllQuotedMessages.mockImplementation(async () => {
			quoted = [];
		});
		jest.mocked(chat.data.findMessageByID).mockResolvedValue(original);
		mockedProcessMessageEditing
			.mockImplementationOnce(async () => {
				mid = undefined;
				return true;
			})
			.mockResolvedValue(false);

		await sendMessage(chat, { text: 'edited message' });

		expect(chat.data.composeMessage).toHaveBeenLastCalledWith(
			'edited message',
			expect.objectContaining({ quotedMessages: [], originalMessage: original }),
		);
		expect(chat.composer?.quotedMessages.get()).toEqual([pendingQuote]);

		await sendMessage(chat, { text: 'new message' });

		expect(chat.data.composeMessage).toHaveBeenLastCalledWith(
			'new message',
			expect.objectContaining({ quotedMessages: [pendingQuote], originalMessage: null }),
		);
		expect(dismissAllQuotedMessages).toHaveBeenCalledTimes(1);
		expect(chat.composer?.quotedMessages.get()).toEqual([]);
		expect(delivery.send).toHaveBeenCalledTimes(1);
	});

	it('should attach and dismiss the pending quote if editing is cancelled during findMessageByID', async () => {
		const original = createFakeMessage({ _id: 'edit-id', msg: 'original message' });
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'pending quote' });
		let mid: string | undefined = original._id;
		let quoted = [pendingQuote];
		const { chat, dismissAllQuotedMessages, dismissQuotedMessage, getQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockImplementation(() => mid);
		getQuotedMessages.mockImplementation(() => quoted);
		dismissQuotedMessage.mockImplementation(async (quoteId) => {
			quoted = quoted.filter(({ _id }) => _id !== quoteId);
		});
		jest.mocked(chat.data.findMessageByID).mockImplementation(async () => {
			mid = undefined;
			return original;
		});
		jest.mocked(chat.data.composeMessage).mockImplementation(async (text, { quotedMessages, originalMessage }) =>
			createFakeMessage({
				_id: originalMessage?._id ?? 'fresh-id',
				msg: quotedMessages.length > 0 ? `quoted: ${text}` : text,
			}),
		);
		mockedProcessMessageEditing.mockImplementation(async () => Boolean(mid));

		await sendMessage(chat, { text: 'new message' });

		expect(delivery.prepare).toHaveBeenCalledTimes(1);
		expect(delivery.prepare).toHaveBeenCalledWith(expect.objectContaining({ _id: 'fresh-id', msg: 'quoted: new message' }));
		expect(mockedProcessMessageEditing).toHaveBeenCalledTimes(1);
		expect(delivery.send).toHaveBeenCalledTimes(1);
		expect(delivery.send).toHaveBeenCalledWith(expect.objectContaining({ _id: 'fresh-id', msg: 'quoted: new message' }), undefined);
		expect(mockedAfterSendMessageCallback).toHaveBeenCalledWith(
			expect.objectContaining({ _id: 'fresh-id', msg: 'quoted: new message' }),
			expect.any(String),
		);
		expect(dismissQuotedMessage).toHaveBeenCalledTimes(1);
		expect(dismissQuotedMessage).toHaveBeenCalledWith(pendingQuote._id);
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(chat.composer?.quotedMessages.get()).toEqual([]);
	});

	it('should attach and dismiss the pending quote if editing is cancelled during async composeMessage', async () => {
		const original = createFakeMessage({ _id: 'edit-id', msg: 'original message' });
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'pending quote' });
		let mid: string | undefined = original._id;
		let quoted = [pendingQuote];
		const { chat, dismissAllQuotedMessages, dismissQuotedMessage, getQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockImplementation(() => mid);
		getQuotedMessages.mockImplementation(() => quoted);
		dismissQuotedMessage.mockImplementation(async (quoteId) => {
			quoted = quoted.filter(({ _id }) => _id !== quoteId);
		});
		jest.mocked(chat.data.findMessageByID).mockResolvedValue(original);
		jest.mocked(chat.data.composeMessage).mockImplementation(async (text, { quotedMessages, originalMessage }) => {
			mid = undefined;
			return createFakeMessage({
				_id: originalMessage?._id ?? 'fresh-id',
				msg: quotedMessages.length > 0 ? `quoted: ${text}` : text,
			});
		});
		mockedProcessMessageEditing.mockImplementation(async () => Boolean(mid));

		await sendMessage(chat, { text: 'new message' });

		expect(delivery.prepare).toHaveBeenCalledTimes(1);
		expect(delivery.prepare).toHaveBeenCalledWith(expect.objectContaining({ _id: 'fresh-id', msg: 'quoted: new message' }));
		expect(delivery.send).toHaveBeenCalledTimes(1);
		expect(delivery.send).toHaveBeenCalledWith(expect.objectContaining({ _id: 'fresh-id', msg: 'quoted: new message' }), undefined);
		expect(mockedAfterSendMessageCallback).toHaveBeenCalledWith(
			expect.objectContaining({ _id: 'fresh-id', msg: 'quoted: new message' }),
			expect.any(String),
		);
		expect(dismissQuotedMessage).toHaveBeenCalledTimes(1);
		expect(dismissQuotedMessage).toHaveBeenCalledWith(pendingQuote._id);
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(chat.composer?.quotedMessages.get()).toEqual([]);
	});

	it('should attach and dismiss the pending quote once if editing is cancelled during pre-upload stages', async () => {
		const original = createFakeMessage({ _id: 'edit-id', msg: 'original message' });
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'pending quote' });
		let mid: string | undefined = original._id;
		let quoted = [pendingQuote];
		const { chat, dismissAllQuotedMessages, dismissQuotedMessage, getQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockImplementation(() => mid);
		getQuotedMessages.mockImplementation(() => quoted);
		dismissQuotedMessage.mockImplementation(async (quoteId) => {
			quoted = quoted.filter(({ _id }) => _id !== quoteId);
		});
		jest.mocked(chat.data.findMessageByID).mockResolvedValue(original);
		jest.mocked(chat.data.composeMessage).mockImplementation(async (text, { quotedMessages, originalMessage }) =>
			createFakeMessage({
				_id: originalMessage?._id ?? 'fresh-id',
				msg: quotedMessages.length > 0 ? `quoted: ${text}` : text,
			}),
		);
		mockedProcessSetReaction.mockImplementationOnce(async () => {
			mid = undefined;
			return false;
		});
		mockedProcessMessageEditing.mockImplementation(async () => Boolean(mid));

		await sendMessage(chat, { text: 'new message' });

		expect(delivery.prepare).toHaveBeenCalledTimes(1);
		expect(delivery.prepare).toHaveBeenCalledWith(expect.objectContaining({ _id: 'fresh-id', msg: 'quoted: new message' }));
		expect(delivery.send).toHaveBeenCalledTimes(1);
		expect(delivery.send).toHaveBeenCalledWith(expect.objectContaining({ _id: 'fresh-id', msg: 'quoted: new message' }), undefined);
		expect(mockedAfterSendMessageCallback).toHaveBeenCalledWith(
			expect.objectContaining({ _id: 'fresh-id', msg: 'quoted: new message' }),
			expect.any(String),
		);
		expect(dismissQuotedMessage).toHaveBeenCalledTimes(1);
		expect(dismissQuotedMessage).toHaveBeenCalledWith(pendingQuote._id);
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(chat.composer?.quotedMessages.get()).toEqual([]);
	});

	it('should resolve pending quotes before processMessageUploads when editing is cancelled before uploads', async () => {
		const original = createFakeMessage({ _id: 'edit-id', msg: 'original message' });
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'pending quote' });
		let mid: string | undefined = original._id;
		let quoted = [pendingQuote];
		const { chat, clear, dismissAllQuotedMessages, dismissQuotedMessage, getQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockImplementation(() => mid);
		getQuotedMessages.mockImplementation(() => quoted);
		dismissQuotedMessage.mockImplementation(async (quoteId) => {
			quoted = quoted.filter(({ _id }) => _id !== quoteId);
		});
		jest.mocked(chat.data.findMessageByID).mockResolvedValue(original);
		jest
			.mocked(chat.data.composeMessage)
			.mockImplementation(async (text, { quotedMessages }) =>
				createFakeMessage({ msg: quotedMessages.length > 0 ? `quoted: ${text}` : text }),
			);
		mockedProcessTooLongMessage.mockImplementationOnce(async () => {
			mid = undefined;
			return false;
		});
		mockedProcessMessageUploads.mockImplementationOnce(async () => !mid);

		await sendMessage(chat, { text: 'new message', isSlashCommandAllowed: true });

		expect(mockedProcessMessageUploads).toHaveBeenCalledWith(chat, expect.objectContaining({ msg: 'quoted: new message' }));
		expect(clear).toHaveBeenCalledTimes(1);
		expect(dismissQuotedMessage).toHaveBeenCalledTimes(1);
		expect(dismissQuotedMessage).toHaveBeenCalledWith(pendingQuote._id);
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(chat.composer?.quotedMessages.get()).toEqual([]);
		expect(delivery.prepare).not.toHaveBeenCalled();
		expect(delivery.send).not.toHaveBeenCalled();
		expect(mockedAfterSendMessageCallback).toHaveBeenCalledWith(
			expect.objectContaining({ msg: 'quoted: new message' }),
			expect.any(String),
		);
	});

	it('should run delivery.prepare once when editing is cancelled during processMessageUploads', async () => {
		const original = createFakeMessage({ _id: 'edit-id', msg: 'original message' });
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'pending quote' });
		let mid: string | undefined = original._id;
		let quoted = [pendingQuote];
		const { chat, dismissAllQuotedMessages, dismissQuotedMessage, getQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockImplementation(() => mid);
		getQuotedMessages.mockImplementation(() => quoted);
		dismissQuotedMessage.mockImplementation(async (quoteId) => {
			quoted = quoted.filter(({ _id }) => _id !== quoteId);
		});
		jest.mocked(chat.data.findMessageByID).mockResolvedValue(original);
		jest.mocked(chat.data.composeMessage).mockImplementation(async (text, { quotedMessages, originalMessage }) =>
			createFakeMessage({
				_id: originalMessage?._id ?? 'fresh-id',
				msg: quotedMessages.length > 0 ? `quoted: ${text}` : text,
			}),
		);
		mockedProcessMessageUploads.mockImplementationOnce(async () => {
			mid = undefined;
			return false;
		});
		mockedProcessMessageEditing.mockImplementation(async () => Boolean(mid));

		await sendMessage(chat, { text: 'new message' });

		expect(delivery.prepare).toHaveBeenCalledTimes(1);
		expect(delivery.prepare).toHaveBeenCalledWith(expect.objectContaining({ _id: 'fresh-id', msg: 'quoted: new message' }));
		expect(delivery.send).toHaveBeenCalledTimes(1);
		expect(delivery.send).toHaveBeenCalledWith(expect.objectContaining({ _id: 'fresh-id', msg: 'quoted: new message' }), undefined);
		expect(mockedAfterSendMessageCallback).toHaveBeenCalledWith(
			expect.objectContaining({ _id: 'fresh-id', msg: 'quoted: new message' }),
			expect.any(String),
		);
		expect(dismissQuotedMessage).toHaveBeenCalledTimes(1);
		expect(dismissQuotedMessage).toHaveBeenCalledWith(pendingQuote._id);
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(chat.composer?.quotedMessages.get()).toEqual([]);
	});

	it('should encrypt and send the pending quote without copying stale E2EE edit attachments when cancelled during delivery.prepare', async () => {
		const original = createFakeMessage({
			_id: 'edit-id',
			msg: 'original message',
			t: 'e2e',
			attachments: [{ title: 'edit-only.txt', title_link: '/file-upload/1/edit-only.txt' }],
			file: { _id: 'file-1', name: 'edit-only.txt', type: 'text/plain', size: 10, format: 'txt' },
		});
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'pending quote' });
		let mid: string | undefined = original._id;
		let quoted = [pendingQuote];
		const { chat, dismissAllQuotedMessages, dismissQuotedMessage, getQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockImplementation(() => mid);
		getQuotedMessages.mockImplementation(() => quoted);
		dismissQuotedMessage.mockImplementation(async (quoteId) => {
			quoted = quoted.filter(({ _id }) => _id !== quoteId);
		});
		jest.mocked(chat.data.findMessageByID).mockResolvedValue(original);
		jest.mocked(chat.data.composeMessage).mockImplementation(async (text, { quotedMessages, originalMessage }) =>
			createFakeMessage({
				_id: originalMessage?._id ?? 'fresh-id',
				msg: quotedMessages.length > 0 ? `quoted: ${text}` : text,
			}),
		);
		delivery.prepare
			.mockImplementationOnce(async (message) => {
				mid = undefined;
				return {
					...message,
					t: 'e2e',
					content: { algorithm: 'rc.v2.aes-sha2', ciphertext: `enc:${message.msg}`, iv: 'iv', kid: 'kid' },
					msg: '',
				};
			})
			.mockImplementationOnce(async (message) => ({
				...message,
				t: 'e2e',
				content: { algorithm: 'rc.v2.aes-sha2', ciphertext: `enc:${message.msg}`, iv: 'iv', kid: 'kid' },
				msg: '',
			}));
		mockedProcessMessageEditing.mockImplementation(async () => Boolean(mid));

		await sendMessage(chat, { text: 'new message' });

		expect(delivery.prepare).toHaveBeenCalledTimes(2);
		expect(delivery.prepare).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining({
				_id: 'edit-id',
				attachments: original.attachments,
				file: original.file,
			}),
		);
		expect(delivery.prepare).toHaveBeenNthCalledWith(2, expect.objectContaining({ _id: 'fresh-id', msg: 'quoted: new message' }));
		expect(delivery.prepare.mock.calls[1]?.[0]?.attachments).toBeUndefined();
		expect(delivery.prepare.mock.calls[1]?.[0]?.file).toBeUndefined();
		expect(mockedProcessMessageEditing).toHaveBeenCalledTimes(1);
		expect(delivery.send).toHaveBeenCalledTimes(1);
		const sentMessage = delivery.send.mock.calls[0]?.[0] as Record<string, unknown>;
		expect(sentMessage).toEqual(
			expect.objectContaining({
				_id: 'fresh-id',
				t: 'e2e',
				content: { algorithm: 'rc.v2.aes-sha2', ciphertext: 'enc:quoted: new message', iv: 'iv', kid: 'kid' },
			}),
		);
		expect(sentMessage.attachments).toBeUndefined();
		expect(sentMessage.file).toBeUndefined();
		expect(mockedAfterSendMessageCallback).toHaveBeenCalledWith(sentMessage, expect.any(String));
		expect(dismissQuotedMessage).toHaveBeenCalledTimes(1);
		expect(dismissQuotedMessage).toHaveBeenCalledWith(pendingQuote._id);
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(chat.composer?.quotedMessages.get()).toEqual([]);
	});

	it('should not dismiss quotes or copy stale E2EE edit attachments when editing without pending quotes is cancelled', async () => {
		const original = createFakeMessage({
			_id: 'edit-id',
			msg: 'original message',
			t: 'e2e',
			attachments: [{ title: 'edit-only.txt', title_link: '/file-upload/1/edit-only.txt' }],
			file: { _id: 'file-1', name: 'edit-only.txt', type: 'text/plain', size: 10, format: 'txt' },
		});
		let mid: string | undefined = original._id;
		const { chat, dismissAllQuotedMessages, dismissQuotedMessage } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockImplementation(() => mid);
		jest.mocked(chat.data.findMessageByID).mockImplementationOnce(async () => {
			mid = undefined;
			return original;
		});
		jest.mocked(chat.data.composeMessage).mockImplementation(async (text, { originalMessage }) =>
			createFakeMessage({
				_id: originalMessage?._id ?? 'fresh-id',
				msg: text,
			}),
		);
		mockedProcessMessageEditing.mockImplementation(async () => Boolean(mid));

		await sendMessage(chat, { text: 'new message' });

		expect(chat.data.composeMessage).toHaveBeenCalledTimes(2);
		expect(dismissQuotedMessage).not.toHaveBeenCalled();
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(delivery.prepare).toHaveBeenCalledTimes(1);
		expect(delivery.prepare).toHaveBeenCalledWith(expect.objectContaining({ _id: 'fresh-id', msg: 'new message' }));
		expect(delivery.send).toHaveBeenCalledTimes(1);
		const sentMessage = delivery.send.mock.calls[0]?.[0] as Record<string, unknown>;
		expect(sentMessage._id).toBe('fresh-id');
		expect(sentMessage.attachments).toBeUndefined();
		expect(sentMessage.file).toBeUndefined();
	});

	it('should drop edit _id and copied E2EE attachments/file when editing without pending quotes is cancelled during delivery.prepare', async () => {
		const original = createFakeMessage({
			_id: 'edit-id',
			msg: 'original message',
			t: 'e2e',
			attachments: [{ title: 'edit-only.txt', title_link: '/file-upload/1/edit-only.txt' }],
			file: { _id: 'file-1', name: 'edit-only.txt', type: 'text/plain', size: 10, format: 'txt' },
		});
		let mid: string | undefined = original._id;
		const { chat, dismissAllQuotedMessages, dismissQuotedMessage } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockImplementation(() => mid);
		jest.mocked(chat.data.findMessageByID).mockResolvedValue(original);
		jest.mocked(chat.data.composeMessage).mockImplementation(async (text, { originalMessage }) =>
			createFakeMessage({
				_id: originalMessage?._id ?? 'fresh-id',
				msg: text,
			}),
		);
		delivery.prepare.mockImplementationOnce(async (message) => {
			mid = undefined;
			return { ...message };
		});
		mockedProcessMessageEditing.mockImplementation(async () => Boolean(mid));

		await sendMessage(chat, { text: 'new message' });

		expect(chat.data.composeMessage).toHaveBeenCalledTimes(2);
		expect(dismissQuotedMessage).not.toHaveBeenCalled();
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(delivery.prepare).toHaveBeenCalledTimes(2);
		expect(delivery.prepare).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining({
				_id: 'edit-id',
				attachments: original.attachments,
				file: original.file,
			}),
		);
		expect(delivery.prepare).toHaveBeenNthCalledWith(2, expect.objectContaining({ _id: 'fresh-id', msg: 'new message' }));
		expect(delivery.send).toHaveBeenCalledTimes(1);
		const sentMessage = delivery.send.mock.calls[0]?.[0] as Record<string, unknown>;
		expect(sentMessage._id).toBe('fresh-id');
		expect(sentMessage.attachments).toBeUndefined();
		expect(sentMessage.file).toBeUndefined();
	});

	it('should keep edit submissions out of processSlashCommand when a quote is pending', async () => {
		const original = createFakeMessage({ _id: 'edit-id', msg: 'original message' });
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'pending quote' });
		const { chat, dismissAllQuotedMessages, dismissQuotedMessage, getQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockReturnValue(original._id);
		getQuotedMessages.mockReturnValue([pendingQuote]);
		jest.mocked(chat.data.findMessageByID).mockResolvedValue(original);
		jest.mocked(chat.data.composeMessage).mockResolvedValue(createFakeMessage({ _id: original._id, msg: '/topic updated' }));
		mockedProcessMessageEditing.mockResolvedValueOnce(true);

		await sendMessage(chat, { text: '/topic updated', isSlashCommandAllowed: true });

		expect(mockedProcessSlashCommand).not.toHaveBeenCalled();
		expect(mockedProcessMessageEditing).toHaveBeenCalledTimes(1);
		expect(dismissQuotedMessage).not.toHaveBeenCalled();
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(delivery.send).not.toHaveBeenCalled();
	});

	it('should validate message length after resolving pending quotes before dismissing or preparing uploads', async () => {
		const original = createFakeMessage({ _id: 'edit-id', msg: 'original message' });
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'pending quote' });
		let mid: string | undefined = original._id;
		const { chat, dismissAllQuotedMessages, dismissQuotedMessage, getQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockImplementation(() => mid);
		getQuotedMessages.mockReturnValue([pendingQuote]);
		jest.mocked(chat.data.findMessageByID).mockImplementationOnce(async () => {
			mid = undefined;
			return original;
		});
		jest
			.mocked(chat.data.composeMessage)
			.mockImplementation(async (text, { quotedMessages }) =>
				createFakeMessage({ msg: quotedMessages.length > 0 ? `quoted: ${text}` : text }),
			);
		mockedProcessTooLongMessage.mockResolvedValueOnce(false).mockResolvedValueOnce(true);

		await sendMessage(chat, { text: 'new message' });

		expect(mockedProcessTooLongMessage).toHaveBeenCalledTimes(2);
		expect(mockedProcessTooLongMessage).toHaveBeenNthCalledWith(2, chat, expect.objectContaining({ msg: 'quoted: new message' }));
		expect(dismissQuotedMessage).not.toHaveBeenCalled();
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(mockedProcessMessageUploads).not.toHaveBeenCalled();
		expect(delivery.prepare).not.toHaveBeenCalled();
		expect(delivery.send).not.toHaveBeenCalled();
	});

	it('should validate message length after resolving pending quotes in the late-cancel fallback before preparing or dismissing quotes', async () => {
		const original = createFakeMessage({ _id: 'edit-id', msg: 'original message' });
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'pending quote' });
		let mid: string | undefined = original._id;
		const { chat, dismissAllQuotedMessages, dismissQuotedMessage, getQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockImplementation(() => mid);
		getQuotedMessages.mockReturnValue([pendingQuote]);
		jest.mocked(chat.data.findMessageByID).mockResolvedValue(original);
		jest
			.mocked(chat.data.composeMessage)
			.mockImplementation(async (text, { quotedMessages }) =>
				createFakeMessage({ msg: quotedMessages.length > 0 ? `quoted: ${text}` : text }),
			);
		delivery.prepare.mockImplementationOnce(async (message) => {
			mid = undefined;
			return { ...message };
		});
		mockedProcessMessageEditing.mockImplementation(async () => Boolean(mid));
		mockedProcessTooLongMessage.mockResolvedValueOnce(false).mockResolvedValueOnce(true);

		await sendMessage(chat, { text: 'new message' });

		expect(mockedProcessTooLongMessage).toHaveBeenCalledTimes(2);
		expect(mockedProcessTooLongMessage).toHaveBeenNthCalledWith(2, chat, expect.objectContaining({ msg: 'quoted: new message' }));
		expect(delivery.prepare).toHaveBeenCalledTimes(1);
		expect(dismissQuotedMessage).not.toHaveBeenCalled();
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(delivery.send).not.toHaveBeenCalled();
	});

	it('should dismiss only the quotes captured for the fallback message when a new quote is added while delivery.prepare awaits', async () => {
		const original = createFakeMessage({ _id: 'edit-id', msg: 'original message' });
		const quoteA = createFakeMessage({ _id: 'quote-a', msg: 'quote A' });
		const quoteB = createFakeMessage({ _id: 'quote-b', msg: 'quote B' });
		let mid: string | undefined = original._id;
		let quoted = [quoteA];
		const { chat, dismissAllQuotedMessages, dismissQuotedMessage, getQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockImplementation(() => mid);
		getQuotedMessages.mockImplementation(() => quoted);
		dismissQuotedMessage.mockImplementation(async (quoteId) => {
			quoted = quoted.filter(({ _id }) => _id !== quoteId);
		});
		jest.mocked(chat.data.findMessageByID).mockResolvedValue(original);
		jest.mocked(chat.data.composeMessage).mockImplementation(async (text, { quotedMessages, originalMessage }) =>
			createFakeMessage({
				_id: originalMessage?._id ?? 'fresh-id',
				msg: quotedMessages.length > 0 ? `${quotedMessages.map(({ _id }) => _id).join(',')}: ${text}` : text,
			}),
		);
		delivery.prepare
			.mockImplementationOnce(async (message) => {
				mid = undefined;
				return { ...message };
			})
			.mockImplementationOnce(async (message) => {
				quoted.push(quoteB);
				return { ...message };
			});
		mockedProcessMessageEditing.mockImplementation(async () => Boolean(mid));

		await sendMessage(chat, { text: 'new message' });

		expect(dismissQuotedMessage).toHaveBeenCalledTimes(1);
		expect(dismissQuotedMessage).toHaveBeenCalledWith(quoteA._id);
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(chat.composer?.quotedMessages.get()).toEqual([quoteB]);
		expect(delivery.send).toHaveBeenCalledWith(expect.objectContaining({ msg: 'quote-a: new message' }), undefined);
	});

	it('should recompose pending quotes before slash-command dispatch when a slash-prefixed edit is cancelled early', async () => {
		const original = createFakeMessage({ _id: 'edit-id', msg: 'original message' });
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'pending quote' });
		let mid: string | undefined = original._id;
		let quoted = [pendingQuote];
		const { chat, dismissAllQuotedMessages, dismissQuotedMessage, getQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockImplementation(() => mid);
		getQuotedMessages.mockImplementation(() => quoted);
		dismissQuotedMessage.mockImplementation(async (quoteId) => {
			quoted = quoted.filter(({ _id }) => _id !== quoteId);
		});
		jest.mocked(chat.data.findMessageByID).mockImplementationOnce(async () => {
			mid = undefined;
			return original;
		});
		jest.mocked(chat.data.composeMessage).mockImplementation(async (text, { quotedMessages, originalMessage }) =>
			createFakeMessage({
				_id: originalMessage?._id ?? 'fresh-id',
				msg: quotedMessages.length > 0 ? `[ ](https://chat.local/?msg=${quotedMessages[0]._id}) ${text}` : text,
			}),
		);
		mockedProcessSlashCommand.mockImplementationOnce(async (_chat, message) => message.msg.startsWith('/'));
		mockedProcessMessageEditing.mockImplementation(async () => Boolean(mid));

		await sendMessage(chat, { text: '/topic updated', isSlashCommandAllowed: true });

		expect(chat.data.composeMessage).toHaveBeenCalledTimes(2);
		expect(mockedProcessSlashCommand).toHaveBeenCalledTimes(1);
		expect(mockedProcessSlashCommand).toHaveBeenCalledWith(
			chat,
			expect.objectContaining({ _id: 'fresh-id', msg: '[ ](https://chat.local/?msg=quote-id) /topic updated' }),
		);
		expect(mockedProcessSlashCommand).not.toHaveBeenCalledWith(chat, expect.objectContaining({ msg: '/topic updated' }));
		expect(dismissQuotedMessage).toHaveBeenCalledTimes(1);
		expect(dismissQuotedMessage).toHaveBeenCalledWith(pendingQuote._id);
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(chat.composer?.quotedMessages.get()).toEqual([]);
		expect(delivery.send).toHaveBeenCalledTimes(1);
		const sentMessage = delivery.send.mock.calls[0]?.[0] as Record<string, unknown>;
		expect(sentMessage._id).toBe('fresh-id');
		expect(sentMessage.msg).toBe('[ ](https://chat.local/?msg=quote-id) /topic updated');
	});

	it('should restore the unquoted draft and retain pending quotes when pre-upload length validation aborts, then quote once on retry', async () => {
		const original = createFakeMessage({ _id: 'edit-id', msg: 'original message' });
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'pending quote' });
		let mid: string | undefined = original._id;
		let quoted = [pendingQuote];
		const { chat, setText, dismissAllQuotedMessages, dismissQuotedMessage, getQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockImplementation(() => mid);
		getQuotedMessages.mockImplementation(() => quoted);
		dismissQuotedMessage.mockImplementation(async (quoteId) => {
			quoted = quoted.filter(({ _id }) => _id !== quoteId);
		});
		dismissAllQuotedMessages.mockImplementation(async () => {
			quoted = [];
		});
		jest.mocked(chat.data.findMessageByID).mockImplementationOnce(async () => {
			mid = undefined;
			return original;
		});
		jest.mocked(chat.data.composeMessage).mockImplementation(async (text, { quotedMessages, originalMessage }) =>
			createFakeMessage({
				_id: originalMessage?._id ?? 'fresh-id',
				msg: [...quotedMessages.map(({ _id }) => `[ ](https://chat.local/?msg=${_id})`), text].join('\n'),
			}),
		);
		mockedSettingsPeek.mockImplementation((key) => {
			if (key === 'Message_MaxAllowedSize') {
				return 45;
			}
			return false;
		});
		mockedProcessTooLongMessage.mockImplementation(actualProcessTooLongMessage);

		const unquotedDraft = '123456789012345';
		chat.composer?.setText('stale composer content');
		await sendMessage(chat, { text: unquotedDraft });

		expect(mockedDispatchToastMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
		expect(setText).toHaveBeenLastCalledWith(unquotedDraft);
		expect(chat.composer?.text).toBe(unquotedDraft);
		expect(dismissQuotedMessage).not.toHaveBeenCalled();
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(chat.composer?.quotedMessages.get()).toEqual([pendingQuote]);
		expect(delivery.send).not.toHaveBeenCalled();

		// Shorten the restored unquoted draft so it fits within Message_MaxAllowedSize on retry.
		chat.composer?.setText('short');
		await sendMessage(chat, { text: chat.composer?.text ?? '' });

		expect(delivery.send).toHaveBeenCalledTimes(1);
		const sentMessage = delivery.send.mock.calls[0]?.[0] as Record<string, unknown>;
		expect(sentMessage.msg).toBe('[ ](https://chat.local/?msg=quote-id)\nshort');
		expect(chat.composer?.quotedMessages.get()).toEqual([]);
	});

	it('should restore the unquoted draft and retain pending quotes when late-cancel fallback length validation aborts, then quote once on retry', async () => {
		const original = createFakeMessage({ _id: 'edit-id', msg: 'original message' });
		const pendingQuote = createFakeMessage({ _id: 'quote-id', msg: 'pending quote' });
		let mid: string | undefined = original._id;
		let quoted = [pendingQuote];
		const { chat, setText, dismissAllQuotedMessages, dismissQuotedMessage, getQuotedMessages } = createChat();
		jest.spyOn(chat.currentEditingMessage, 'getMID').mockImplementation(() => mid);
		getQuotedMessages.mockImplementation(() => quoted);
		dismissQuotedMessage.mockImplementation(async (quoteId) => {
			quoted = quoted.filter(({ _id }) => _id !== quoteId);
		});
		dismissAllQuotedMessages.mockImplementation(async () => {
			quoted = [];
		});
		jest.mocked(chat.data.findMessageByID).mockResolvedValue(original);
		jest.mocked(chat.data.composeMessage).mockImplementation(async (text, { quotedMessages, originalMessage }) =>
			createFakeMessage({
				_id: originalMessage?._id ?? 'fresh-id',
				msg: [...quotedMessages.map(({ _id }) => `[ ](https://chat.local/?msg=${_id})`), text].join('\n'),
			}),
		);
		delivery.prepare.mockImplementationOnce(async (message) => {
			mid = undefined;
			return { ...message };
		});
		mockedProcessMessageEditing.mockImplementation(async () => Boolean(mid));
		mockedSettingsPeek.mockImplementation((key) => {
			if (key === 'Message_MaxAllowedSize') {
				return 45;
			}
			return false;
		});
		mockedProcessTooLongMessage.mockImplementation(actualProcessTooLongMessage);

		const unquotedDraft = '123456789012345';
		chat.composer?.setText(unquotedDraft);
		await sendMessage(chat, { text: chat.composer?.text ?? '' });

		expect(mockedDispatchToastMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
		expect(setText).toHaveBeenLastCalledWith(unquotedDraft);
		expect(chat.composer?.text).toBe(unquotedDraft);
		expect(dismissQuotedMessage).not.toHaveBeenCalled();
		expect(dismissAllQuotedMessages).not.toHaveBeenCalled();
		expect(chat.composer?.quotedMessages.get()).toEqual([pendingQuote]);
		expect(delivery.send).not.toHaveBeenCalled();

		// Shorten the restored unquoted draft so it fits within Message_MaxAllowedSize on retry.
		chat.composer?.setText('short');
		await sendMessage(chat, { text: chat.composer?.text ?? '' });

		expect(delivery.send).toHaveBeenCalledTimes(1);
		const sentMessage = delivery.send.mock.calls[0]?.[0] as Record<string, unknown>;
		expect(sentMessage.msg).toBe('[ ](https://chat.local/?msg=quote-id)\nshort');
		expect(chat.composer?.quotedMessages.get()).toEqual([]);
	});
});
