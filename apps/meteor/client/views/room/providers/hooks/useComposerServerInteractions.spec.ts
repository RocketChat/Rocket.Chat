import type { IMessage } from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';
import { renderHook, waitFor } from '@testing-library/react';

import type { ChatAPI } from '../../../../lib/chats/ChatAPI';
import { useComposerServerInteractions } from './useComposerServerInteractions';

const createChat = () => {
	const events = new Emitter<Record<string, unknown>>();
	const message = { _id: 'mid' } as IMessage;
	const composer = { replyWith: jest.fn(), setCursorToEnd: jest.fn(), insertText: jest.fn(), quoteMessage: jest.fn() };
	const getMessageByID = jest.fn().mockResolvedValue(message);
	const chat = {
		composer,
		data: { getMessageByID },
		currentEditingMessage: { getMID: jest.fn() },
		ActionManager: { on: events.on.bind(events), off: events.off.bind(events) },
	} as unknown as ChatAPI;

	return { chat, editing: jest.mocked(chat.currentEditingMessage.getMID), events, composer, getMessageByID, message };
};

const base = { triggerId: 't', appId: 'app', rid: 'rid' };

describe('useComposerServerInteractions', () => {
	it('replaces the composer text by default', async () => {
		const { chat, events, composer } = createChat();
		renderHook(() => useComposerServerInteractions(chat, { rid: 'rid' }));

		events.emit('composer', { ...base, type: 'composer.insert', text: 'hello' });

		await waitFor(() => expect(composer.replyWith).toHaveBeenCalledWith('hello'));
		expect(composer.insertText).not.toHaveBeenCalled();
	});

	it('inserts into the composer text in append mode', async () => {
		const { chat, events, composer } = createChat();
		renderHook(() => useComposerServerInteractions(chat, { rid: 'rid' }));

		events.emit('composer', { ...base, type: 'composer.insert', text: 'hello', mode: 'append' });

		await waitFor(() => expect(composer.insertText).toHaveBeenCalledWith('hello'));
		expect(composer.replyWith).not.toHaveBeenCalled();
	});

	it('fetches the message and quotes it', async () => {
		const { chat, events, composer, getMessageByID, message } = createChat();
		renderHook(() => useComposerServerInteractions(chat, { rid: 'rid' }));

		events.emit('composer', { ...base, type: 'composer.quote', mid: 'mid' });

		await waitFor(() => expect(composer.quoteMessage).toHaveBeenCalledWith(message));
		expect(getMessageByID).toHaveBeenCalledWith('mid');
	});

	it.each([
		['another room', { rid: 'other' }, { rid: 'rid' }],
		['a thread, in the main composer', { tmid: 'thread' }, { rid: 'rid' }],
		['the main room, in a thread composer', {}, { rid: 'rid', tmid: 'thread' }],
		['another thread', { tmid: 'other' }, { rid: 'rid', tmid: 'thread' }],
	])('ignores interactions addressed to %s', async (_name, target, chatTarget) => {
		const { chat, events, composer, getMessageByID } = createChat();
		renderHook(() => useComposerServerInteractions(chat, chatTarget));

		events.emit('composer', { ...base, ...target, type: 'composer.insert', text: 'hello' });
		events.emit('composer', { ...base, ...target, type: 'composer.quote', mid: 'mid' });
		await Promise.resolve();

		expect(composer.replyWith).not.toHaveBeenCalled();
		expect(getMessageByID).not.toHaveBeenCalled();
	});

	it('applies interactions addressed to the thread of the composer', async () => {
		const { chat, events, composer } = createChat();
		renderHook(() => useComposerServerInteractions(chat, { rid: 'rid', tmid: 'thread' }));

		events.emit('composer', { ...base, tmid: 'thread', type: 'composer.insert', text: 'hello' });

		await waitFor(() => expect(composer.replyWith).toHaveBeenCalledWith('hello'));
	});

	it('leaves the composer alone while a message is being edited', async () => {
		const { chat, events, editing, composer, getMessageByID } = createChat();
		editing.mockReturnValue('edited');
		renderHook(() => useComposerServerInteractions(chat, { rid: 'rid' }));

		events.emit('composer', { ...base, type: 'composer.insert', text: 'hello', mode: 'append' });
		events.emit('composer', { ...base, type: 'composer.insert', text: 'hello' });
		events.emit('composer', { ...base, type: 'composer.quote', mid: 'mid' });
		await Promise.resolve();

		expect(composer.replyWith).not.toHaveBeenCalled();
		expect(composer.insertText).not.toHaveBeenCalled();
		expect(getMessageByID).not.toHaveBeenCalled();
	});

	it('stops listening on unmount', async () => {
		const { chat, events, composer } = createChat();
		const { unmount } = renderHook(() => useComposerServerInteractions(chat, { rid: 'rid' }));
		unmount();

		events.emit('composer', { ...base, type: 'composer.insert', text: 'hello' });
		await Promise.resolve();

		expect(composer.replyWith).not.toHaveBeenCalled();
	});
});
