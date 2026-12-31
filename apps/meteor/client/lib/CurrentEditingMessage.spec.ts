import type { IMessage } from '@rocket.chat/core-typings';

import { createFakeMessage } from '../../tests/mocks/data';
import type { ChatAPI } from './chats/ChatAPI';
import { processMessageEditing } from './chats/flows/processMessageEditing';
import { CurrentEditingMessage } from './CurrentEditingMessage';

jest.mock('./toast', () => ({ dispatchToastMessage: jest.fn() }));

const message = createFakeMessage({ msg: 'original' });
const other = createFakeMessage({ msg: 'another message' });

const createChat = (updateMessage: () => Promise<void> = async () => undefined) => {
	const drafts = new Map<IMessage['_id'] | undefined, string>();
	const composer = {
		text: '',
		setText: (text: string) => {
			composer.text = text;
		},
		clear: () => composer.setText(''),
		setEditingMode: jest.fn(),
	};
	const chat = {
		composer,
		data: {
			findMessageByID: async (mid: string) => [message, other].find(({ _id }) => _id === mid),
			getDraft: async (mid?: string) => drafts.get(mid),
			saveDraft: async (mid: string | undefined, draft: string) => void drafts.set(mid, draft),
			discardDraft: async (mid?: string) => void drafts.delete(mid),
			updateMessage: jest.fn(updateMessage),
		},
		delivery: { assertCanSend: () => undefined },
	} as unknown as ChatAPI;
	const editing = new CurrentEditingMessage(chat);
	Object.assign(chat, { currentEditingMessage: editing });
	editing.setMID(message._id);
	return { chat, composer, drafts, editing };
};

it('drops the draft an earlier visit left once the edit is saved', async () => {
	const { chat, composer, drafts, editing } = createChat();
	composer.setText('unfinished edit');
	await editing.stop();
	expect(drafts.get(message._id)).toBe('unfinished edit');

	editing.setMID(message._id);
	await processMessageEditing(chat, { ...message, msg: 'saved edit' });
	await editing.stop();

	expect(drafts.get(message._id)).toBeFalsy();
	expect(editing.getMID()).toBeUndefined();
});

it('does not keep what is typed while the edit is being saved as a draft of the edited message', async () => {
	const saved = Promise.withResolvers<void>();
	const { chat, composer, drafts, editing } = createChat(() => saved.promise);
	const processed = processMessageEditing(chat, { ...message, msg: 'saved edit' });
	composer.setText('next message');
	saved.resolve();
	await processed;
	await editing.stop();

	expect(drafts.get(message._id)).toBeFalsy();
	expect(composer.text).toBe('next message');
	expect(composer.setEditingMode).toHaveBeenLastCalledWith(false);
});

it('keeps the draft when the edit could not be saved', async () => {
	const { chat, composer, drafts, editing } = createChat(async () => {
		throw new Error('refused');
	});
	composer.setText('unfinished edit');
	await editing.stop();

	editing.setMID(message._id);
	await processMessageEditing(chat, { ...message, msg: 'refused edit' });

	expect(drafts.get(message._id)).toBe('unfinished edit');
	expect(editing.getMID()).toBeUndefined();
});

it.each(['saved', 'refused'])('leaves an edit started before the first one is %s open', async (outcome) => {
	const saved = Promise.withResolvers<void>();
	const { chat, composer, editing } = createChat(() => saved.promise);
	const processed = processMessageEditing(chat, { ...message, msg: 'saved edit' });
	await editing.stop();
	editing.setMID(other._id);
	composer.setText('editing the other one');
	if (outcome === 'saved') {
		saved.resolve();
	} else {
		saved.reject(new Error('refused'));
	}
	await processed;
	await new Promise((resolve) => setTimeout(resolve));

	expect(editing.getMID()).toBe(other._id);
});
