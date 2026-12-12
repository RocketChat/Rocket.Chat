import type { IMessage } from '@rocket.chat/core-typings';
import type { IActionManager } from '@rocket.chat/ui-contexts';

import { ChatMessages } from './ChatMessages';
import type { ComposerAPI } from './chats/ChatAPI';
import { createFakeMessage } from '../../tests/mocks/data';

const drafts = new Map<string | undefined, string>();
const mockFindMessageByID = jest.fn();
const mockFindPreviousOwnMessage = jest.fn();
const mockFindNextOwnMessage = jest.fn();
const mockCanUpdateMessage = jest.fn();

jest.mock('./UserAction', () => ({
	UserAction: {
		start: jest.fn(),
		performContinuously: jest.fn(),
		stop: jest.fn(),
	},
}));

jest.mock('./chats/readStateManager', () => ({
	ReadStateManager: jest.fn().mockImplementation(() => ({})),
}));

jest.mock('./chats/flows/processMessageEditing', () => ({ processMessageEditing: jest.fn() }));
jest.mock('./chats/flows/processMessageUploads', () => ({ processMessageUploads: jest.fn() }));
jest.mock('./chats/flows/processSetReaction', () => ({ processSetReaction: jest.fn() }));
jest.mock('./chats/flows/processSlashCommand', () => ({ processSlashCommand: jest.fn() }));
jest.mock('./chats/flows/processTooLongMessage', () => ({ processTooLongMessage: jest.fn() }));
jest.mock('./chats/flows/replyBroadcast', () => ({ replyBroadcast: jest.fn() }));
jest.mock('./chats/flows/requestMessageDeletion', () => ({ requestMessageDeletion: jest.fn() }));
jest.mock('./chats/flows/sendMessage', () => ({ sendMessage: jest.fn() }));
jest.mock('./chats/flows/uploadFiles', () => ({ uploadFiles: jest.fn() }));

jest.mock('./chats/data', () => ({
	createDataAPI: () => ({
		findMessageByID: (...args: unknown[]) => mockFindMessageByID(...args),
		findPreviousOwnMessage: (...args: unknown[]) => mockFindPreviousOwnMessage(...args),
		findNextOwnMessage: (...args: unknown[]) => mockFindNextOwnMessage(...args),
		canUpdateMessage: (...args: unknown[]) => mockCanUpdateMessage(...args),
		getDraft: async (mid: string | undefined) => drafts.get(mid),
		saveDraft: async (mid: string | undefined, draft: string) => {
			drafts.set(mid, draft);
		},
		discardDraft: async (mid: string | undefined) => {
			drafts.delete(mid);
		},
	}),
}));

const createComposer = (initialText = '') => {
	let text = initialText;
	return {
		get text() {
			return text;
		},
		setText: jest.fn((value: string) => {
			text = value;
		}),
		setEditingMode: jest.fn(),
		setCursorToStart: jest.fn(),
		setCursorToEnd: jest.fn(),
		focus: jest.fn(),
		clear: jest.fn(() => {
			text = '';
		}),
		release: jest.fn(),
	} as unknown as ComposerAPI;
};

describe('ChatMessages edit draft preservation', () => {
	let chat: ChatMessages;
	let composer: ComposerAPI;
	let msg1: IMessage;
	let msg2: IMessage;

	beforeEach(() => {
		drafts.clear();
		jest.clearAllMocks();

		msg1 = createFakeMessage({ _id: 'msg-1', msg: 'First message' });
		msg2 = createFakeMessage({ _id: 'msg-2', msg: 'Second message' });

		mockCanUpdateMessage.mockResolvedValue(true);
		mockFindMessageByID.mockImplementation(async (id: string) => (id === 'msg-1' ? msg1 : msg2));
		mockFindPreviousOwnMessage.mockResolvedValue(msg2);
		mockFindNextOwnMessage.mockResolvedValue(undefined);

		chat = new ChatMessages({ rid: 'rid', uid: 'uid', actionManager: {} as IActionManager });
		composer = createComposer('');
		chat.setComposerAPI(composer);
	});

	it('preserves unsent composer text when entering edit via editMessage (More -> Edit) and restores it on cancel', async () => {
		composer.setText('KEEP ME');

		await chat.messageEditing.editMessage(msg1);
		expect(composer.text).toBe('First message');

		await chat.currentEditingMessage.cancel();
		await chat.currentEditingMessage.stop();

		expect(composer.text).toBe('KEEP ME');
		expect(composer.setEditingMode).toHaveBeenLastCalledWith(false);
		expect(chat.currentEditingMessage.getMID()).toBeUndefined();
		expect(drafts.has(undefined)).toBe(false);
		expect(drafts.has('msg-1')).toBe(false);
	});

	it('does not resurrect a previously cleared ArrowUp draft on a later More -> Edit -> Cancel', async () => {
		composer.setText('UNSENT ROOM DRAFT');

		await chat.messageEditing.toPreviousMessage();
		expect(composer.text).toBe('Second message');

		await chat.currentEditingMessage.cancel();
		await chat.currentEditingMessage.stop();
		expect(composer.text).toBe('UNSENT ROOM DRAFT');

		composer.clear();
		expect(composer.text).toBe('');

		await chat.messageEditing.editMessage(msg1);
		expect(composer.text).toBe('First message');

		await chat.currentEditingMessage.cancel();
		await chat.currentEditingMessage.stop();
		expect(composer.text).toBe('');
	});

	it('keeps the original pre-edit draft when switching between edited messages', async () => {
		composer.setText('KEEP ME');

		await chat.messageEditing.editMessage(msg1);
		await chat.messageEditing.editMessage(msg2);
		expect(composer.text).toBe('Second message');

		await chat.currentEditingMessage.cancel();
		await chat.currentEditingMessage.stop();

		expect(composer.text).toBe('KEEP ME');
	});

	it('does not overwrite the stashed room draft when the target message cannot be updated', async () => {
		mockCanUpdateMessage.mockResolvedValueOnce(false);
		composer.setText('KEEP ME');

		await chat.messageEditing.editMessage(msg1);

		expect(composer.text).toBe('KEEP ME');
		expect(chat.currentEditingMessage.getMID()).toBeUndefined();
		expect(drafts.has(undefined)).toBe(false);
	});

	it('preserves a non-empty pre-edit room draft when release() runs mid-edit', async () => {
		composer.setText('KEEP ME');

		await chat.messageEditing.editMessage(msg1);
		expect(composer.text).toBe('First message');

		await chat.release();

		expect(composer.text).toBe('KEEP ME');
		expect(composer.clear).not.toHaveBeenCalled();
		expect(chat.currentEditingMessage.getMID()).toBeUndefined();
		expect(drafts.has(undefined)).toBe(false);
	});
});
