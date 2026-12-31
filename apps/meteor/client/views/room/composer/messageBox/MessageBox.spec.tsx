import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { ChatAPI } from '../../../../lib/chats/ChatAPI';
import { useFileUpload } from '../../body/hooks/useFileUpload';
import { useChat } from '../../contexts/ChatContext';
import { useComposerPopupOptions } from '../../contexts/ComposerPopupContext';
import { useRoom, useRoomSubscription } from '../../contexts/RoomContext';
import type { createComposerAPI } from './createComposerAPI';
import MessageBox from './MessageBox';

jest.mock('../../../../lib/rooms/roomCoordinator', () => ({
	roomCoordinator: { getRoomDirectives: () => ({ canSendMessage: () => true }) },
}));
jest.mock('../../../../lib/getURL', () => ({ getURL: (url: string) => url }));
jest.mock('../../hooks/useE2EERoomState', () => ({ useE2EERoomState: jest.fn() }));
jest.mock('../../contexts/ChatContext', () => ({ useChat: jest.fn() }));
jest.mock('../../contexts/RoomContext', () => ({ useRoom: jest.fn(), useRoomSubscription: jest.fn() }));
jest.mock('../../contexts/ComposerPopupContext', () => ({ useComposerPopupOptions: jest.fn() }));
jest.mock('../../body/hooks/useFileUpload', () => ({ useFileUpload: jest.fn() }));

const createChatStub = () => {
	const chat = {
		composer: undefined as ReturnType<typeof createComposerAPI> | undefined,
		setComposerAPI: (composer?: ReturnType<typeof createComposerAPI>) => {
			chat.composer?.release();
			chat.composer = composer;
		},
		currentEditingMessage: { getMID: jest.fn(() => undefined) },
		action: { start: jest.fn(), stop: jest.fn(), performContinuously: jest.fn() },
		emojiPicker: { open: jest.fn(), close: jest.fn() },
		flows: {},
	};

	return chat as unknown as ChatAPI & { composer?: ReturnType<typeof createComposerAPI> };
};

const renderMessageBox = (onSend: jest.Mock, endpointHandler: jest.Mock) => {
	const chat = createChatStub();

	(useChat as jest.Mock).mockReturnValue(chat);

	const view = render(<MessageBox showFormattingTips={false} onSend={onSend} />, {
		wrapper: mockAppRoot().withUserPreference('sendOnEnter', 'normal').withEndpoint('POST', '/v1/rooms.saveDraft', endpointHandler).build(),
	});

	return { chat, ...view };
};

beforeEach(() => {
	(useRoom as jest.Mock).mockReturnValue({ _id: 'rid', t: 'c', name: 'general' });
	(useRoomSubscription as jest.Mock).mockReturnValue({ rid: 'rid' });
	(useComposerPopupOptions as jest.Mock).mockReturnValue([]);
	(useFileUpload as jest.Mock).mockReturnValue({
		hasUploads: false,
		handleUploadFiles: jest.fn(),
		isUploading: false,
		isProcessingUploads: false,
	});
});

afterEach(() => {
	localStorage.clear();
	jest.clearAllMocks();
});

describe('MessageBox drafts', () => {
	it('keeps the draft and caret when the chat instance changes', async () => {
		const user = userEvent.setup();
		const onSend = jest.fn();
		const { rerender } = renderMessageBox(onSend, jest.fn());
		const input = screen.getByRole('textbox', { name: 'Message #general' });
		await user.type(input, 'draft.{ArrowLeft}');

		(useChat as jest.Mock).mockReturnValue(createChatStub());
		rerender(<MessageBox showFormattingTips={false} onSend={onSend} />);

		await user.keyboard('s');
		expect(input).toHaveValue('drafts.');
	});

	it('should not discard a newer draft when a pending send resolves after the room changed', async () => {
		const user = userEvent.setup();
		const endpointHandler = jest.fn(() => null);

		let resolveSend: (() => void) | undefined;
		// Mirrors the real send flow: it clears the composer, then awaits the server response.
		const onSend = jest.fn(() => {
			chat.composer?.clear();

			return new Promise<void>((resolve) => {
				resolveSend = () => resolve();
			});
		});

		const { chat, unmount } = renderMessageBox(onSend, endpointHandler);

		const composer = screen.getByRole('textbox', { name: 'Message #general' });

		// Send a message and keep its response pending.
		await user.type(composer, 'message A');
		// The composer listens for `which`, which userEvent does not set.
		// oxlint-disable-next-line testing-library/prefer-user-event
		fireEvent.keyDown(composer, { key: 'Enter', which: 13, keyCode: 13 });
		await waitFor(() => expect(onSend).toHaveBeenCalledWith(expect.objectContaining({ value: 'message A' })));

		// Type a new draft while the send is still in flight.
		await user.type(composer, 'draft B');
		await waitFor(() => expect(localStorage.getItem('messagebox_rid')).toBe('draft B'));

		// Leave the room: the draft is flushed to the server on unmount.
		unmount();
		await waitFor(() => expect(endpointHandler).toHaveBeenCalledWith({ rid: 'rid', draft: 'draft B' }));

		// The delayed send finally resolves.
		await act(async () => {
			resolveSend?.();
		});

		expect(endpointHandler).toHaveBeenCalledTimes(1);
		expect(endpointHandler).not.toHaveBeenCalledWith(expect.objectContaining({ draft: '' }));
	});

	it('should not persist what is typed while a send is still in flight', async () => {
		const user = userEvent.setup();
		const endpointHandler = jest.fn(() => null);

		(useRoomSubscription as jest.Mock).mockReturnValue({ rid: 'rid', draft: 'message A' });

		let resolveSend: (() => void) | undefined;
		const onSend = jest.fn(() => {
			chat.composer?.clear();

			return new Promise<void>((resolve) => {
				resolveSend = () => resolve();
			});
		});

		const { chat } = renderMessageBox(onSend, endpointHandler);

		const composer = screen.getByRole('textbox', { name: 'Message #general' });

		// Send the stored draft and keep its response pending.
		// oxlint-disable-next-line testing-library/prefer-user-event
		fireEvent.keyDown(composer, { key: 'Enter', which: 13, keyCode: 13 });
		await waitFor(() => expect(onSend).toHaveBeenCalledWith(expect.objectContaining({ value: 'message A' })));

		// The sent draft is discarded right away, without waiting for the response.
		await waitFor(() => expect(endpointHandler).toHaveBeenCalledWith({ rid: 'rid', draft: '' }));

		// Type again, still in the same room, while the send is in flight.
		await user.type(composer, 'draft B');
		await waitFor(() => expect(localStorage.getItem('messagebox_rid')).toBe('draft B'));

		await act(async () => {
			resolveSend?.();
		});

		// Staying in the room keeps the new text local only.
		expect(endpointHandler).toHaveBeenCalledTimes(1);
		expect(endpointHandler).not.toHaveBeenCalledWith(expect.objectContaining({ draft: 'draft B' }));
	});

	it('should keep the draft when the send flow leaves the text in the composer', async () => {
		const user = userEvent.setup();
		const endpointHandler = jest.fn(() => null);

		const onSend = jest.fn(() => Promise.resolve());

		const { unmount } = renderMessageBox(onSend, endpointHandler);

		const composer = screen.getByRole('textbox', { name: 'Message #general' });

		await user.type(composer, 'a message over the limit');
		await waitFor(() => expect(localStorage.getItem('messagebox_rid')).toBe('a message over the limit'));

		// oxlint-disable-next-line testing-library/prefer-user-event
		fireEvent.keyDown(composer, { key: 'Enter', which: 13, keyCode: 13 });
		await waitFor(() => expect(onSend).toHaveBeenCalledWith(expect.objectContaining({ value: 'a message over the limit' })));

		// The unsent text survives a reload…
		await waitFor(() => expect(localStorage.getItem('messagebox_rid')).toBe('a message over the limit'));

		// …and leaving the room.
		unmount();
		await waitFor(() => expect(endpointHandler).toHaveBeenCalledWith({ rid: 'rid', draft: 'a message over the limit' }));
	});
});

describe('MessageBox paste', () => {
	it('should not queue a pasted image while editing a message', async () => {
		const user = userEvent.setup();
		const { chat } = renderMessageBox(
			jest.fn(),
			jest.fn(() => null),
		);
		const { handleUploadFiles } = (useFileUpload as jest.Mock).mock.results[0].value;

		act(() => chat.composer?.setEditingMode(true));

		await user.click(screen.getByRole('textbox', { name: 'Message #general' }));
		const image = new File(['image'], 'image.png', { type: 'image/png' });
		const clipboardData = { items: [{ kind: 'file', type: 'image/png', getAsFile: () => image }], getData: () => '' };
		await user.paste(clipboardData as unknown as DataTransfer);

		expect(handleUploadFiles).not.toHaveBeenCalled();
	});
});

describe('MessageBox draft that arrives after it mounted', () => {
	const arrive = (view: ReturnType<typeof renderMessageBox>) => {
		(useRoomSubscription as jest.Mock).mockReturnValue({ rid: 'rid', draft: 'late draft' });
		view.rerender(<MessageBox showFormattingTips={false} onSend={jest.fn()} />);
	};

	const renderPending = () => {
		(useRoomSubscription as jest.Mock).mockReturnValue({ rid: 'rid', hadDraft: true });
		return renderMessageBox(
			jest.fn(),
			jest.fn(() => null),
		);
	};

	it('should show it when the user changed nothing', () => {
		const view = renderPending();

		arrive(view);

		expect(screen.getByRole('textbox', { name: 'Message #general' })).toHaveValue('late draft');
	});

	it('should not replace what the user typed', async () => {
		const user = userEvent.setup();
		const view = renderPending();
		await user.type(screen.getByRole('textbox', { name: 'Message #general' }), 'typed');

		arrive(view);

		expect(screen.getByRole('textbox', { name: 'Message #general' })).toHaveValue('typed');
	});

	it('should not replace the text of a message that is being edited', () => {
		const view = renderPending();
		view.chat.composer?.setEditingMode(true);

		arrive(view);

		expect(screen.getByRole('textbox', { name: 'Message #general' })).toHaveValue('');
	});

	it('should not replace the composer while an edit of a message is current', () => {
		const view = renderPending();
		(view.chat.currentEditingMessage.getMID as jest.Mock).mockReturnValue('edited-message');

		arrive(view);

		expect(screen.getByRole('textbox', { name: 'Message #general' })).toHaveValue('');
	});

	it('should not replace the composer while a message is quoted', async () => {
		const view = renderPending();
		await act(async () => {
			await view.chat.composer?.quoteMessage({
				_id: 'quoted',
				rid: 'rid',
				msg: 'quoted',
				ts: new Date(),
				u: { _id: 'u', username: 'u' },
			} as never);
		});

		arrive(view);

		expect(screen.getByRole('textbox', { name: 'Message #general' })).toHaveValue('');
	});

	it('should keep the composer mounted and not move the focus', () => {
		const view = renderPending();
		const composer = screen.getByRole('textbox', { name: 'Message #general' });
		const outside = document.createElement('input');
		document.body.appendChild(outside);
		outside.focus();
		const api = view.chat.composer;

		arrive(view);

		expect(composer).toHaveValue('late draft');
		expect(view.chat.composer).toBe(api);
		expect(outside).toHaveFocus();
		outside.remove();
	});
});

describe('MessageBox composer popup Escape', () => {
	const originalScrollIntoView = Element.prototype.scrollIntoView;

	beforeAll(() => {
		Element.prototype.scrollIntoView = jest.fn();
	});

	afterAll(() => {
		Element.prototype.scrollIntoView = originalScrollIntoView;
	});

	const createMentionPopupOption = () => ({
		title: 'People',
		trigger: '@',
		triggerAnywhere: true,
		closeOnEsc: true,
		prefix: '@',
		suffix: ' ',
		getValue: (item: { _id: string }) => item._id,
		getItemsFromLocal: jest.fn(async () => [
			{ _id: 'alice', sort: 0 },
			{ _id: 'bob', sort: 1 },
		]),
		renderItem: ({ item }: { item: { _id: string } }) => <span>{item._id}</span>,
	});

	const createSuspendedPreviewOption = () => ({
		title: 'Preview',
		matchSelectorRegex: /(?:^)(\/[\w\d\S]+ )[^]*$/,
		closeOnEsc: true,
		preview: true,
		getValue: (item: { _id: string }) => item._id,
		getItemsFromLocal: jest.fn(async () => []),
		renderItem: ({ item }: { item: { _id: string } }) => <span>{item._id}</span>,
	});

	const createSuspendedEmojiPopupOption = () => ({
		title: 'Emoji',
		trigger: ':',
		triggerAnywhere: true,
		triggerLength: 2,
		closeOnEsc: true,
		prefix: '',
		getValue: (item: { _id: string }) => item._id,
		getItemsFromLocal: jest.fn(async () => [{ _id: ':smile:', sort: 0 }]),
		renderItem: ({ item }: { item: { _id: string } }) => <span>{item._id}</span>,
	});

	const renderEditingMessageBox = ({
		editing = true,
		resetResult = true,
		onEscape = jest.fn(),
	}: { editing?: boolean; resetResult?: boolean; onEscape?: jest.Mock } = {}) => {
		const reset = jest.fn(async () => resetResult);
		const cancel = jest.fn(async () => undefined);
		const stop = jest.fn(async () => undefined);
		const chat = {
			composer: undefined as ReturnType<typeof createComposerAPI> | undefined,
			setComposerAPI: (composer?: ReturnType<typeof createComposerAPI>) => {
				chat.composer?.release();
				chat.composer = composer;
			},
			currentEditingMessage: {
				getMID: jest.fn(() => (editing ? 'mid-1' : undefined)),
				reset,
				cancel,
				stop,
			},
			action: { start: jest.fn(), stop: jest.fn(), performContinuously: jest.fn() },
			emojiPicker: { open: jest.fn(), close: jest.fn() },
			flows: {},
		} as unknown as ChatAPI & { composer?: ReturnType<typeof createComposerAPI> };

		(useChat as jest.Mock).mockReturnValue(chat);

		const view = render(<MessageBox showFormattingTips={false} onSend={jest.fn()} onEscape={onEscape} />, {
			wrapper: mockAppRoot()
				.withUserPreference('sendOnEnter', 'normal')
				.withEndpoint('POST', '/v1/rooms.saveDraft', () => null)
				.build(),
		});

		return { chat, reset, cancel, stop, onEscape, ...view };
	};

	const pressEscape = (element: HTMLElement) => {
		// The popup and composer listeners inspect `which: 27`, which userEvent does not always populate.
		// oxlint-disable-next-line testing-library/prefer-user-event
		fireEvent.keyDown(element, { key: 'Escape', code: 'Escape', which: 27, keyCode: 27 });
		// oxlint-disable-next-line testing-library/prefer-user-event
		fireEvent.keyUp(element, { key: 'Escape', code: 'Escape', which: 27, keyCode: 27 });
	};

	it('should close only the popup on the first Escape while editing and not reopen on keyup', async () => {
		const user = userEvent.setup();
		(useComposerPopupOptions as jest.Mock).mockReturnValue([createMentionPopupOption()]);
		const { chat, reset, cancel, stop } = renderEditingMessageBox({ resetResult: true });

		const composer = screen.getByRole('textbox', { name: 'Message #general' });
		act(() => chat.composer?.setEditingMode(true));

		await user.type(composer, 'Original @');
		expect(await screen.findByRole('listbox')).toBeInTheDocument();

		pressEscape(composer);

		await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
		expect(composer).toHaveValue('Original @');
		expect(chat.composer?.editing.get()).toBe(true);
		expect(reset).not.toHaveBeenCalled();
		expect(cancel).not.toHaveBeenCalled();
		expect(stop).not.toHaveBeenCalled();
	});

	it('should preserve the three-Escape edit sequence: close popup, reset, then exit editing', async () => {
		const user = userEvent.setup();
		(useComposerPopupOptions as jest.Mock).mockReturnValue([createMentionPopupOption()]);
		const { chat, reset, cancel, stop } = renderEditingMessageBox({ resetResult: true });
		reset.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

		const composer = screen.getByRole('textbox', { name: 'Message #general' });
		act(() => chat.composer?.setEditingMode(true));

		await user.type(composer, 'Original @');
		expect(await screen.findByRole('listbox')).toBeInTheDocument();

		pressEscape(composer);
		await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
		expect(composer).toHaveValue('Original @');
		expect(chat.composer?.editing.get()).toBe(true);
		expect(reset).not.toHaveBeenCalled();

		pressEscape(composer);
		await waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
		expect(cancel).not.toHaveBeenCalled();
		expect(stop).not.toHaveBeenCalled();

		pressEscape(composer);
		await waitFor(() => expect(reset).toHaveBeenCalledTimes(2));
		await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
		await waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
	});

	it('should cancel and stop editing on Escape when reset returns false', async () => {
		(useComposerPopupOptions as jest.Mock).mockReturnValue([createMentionPopupOption()]);
		const { chat, reset, cancel, stop } = renderEditingMessageBox({ resetResult: false });

		const composer = screen.getByRole('textbox', { name: 'Message #general' });
		act(() => chat.composer?.setEditingMode(true));

		pressEscape(composer);

		await waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
		await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
		await waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
	});

	it('should close the popup, stop Escape propagation, and not call onEscape when not editing', async () => {
		const user = userEvent.setup();
		(useComposerPopupOptions as jest.Mock).mockReturnValue([createMentionPopupOption()]);
		const { chat, onEscape } = renderEditingMessageBox({ editing: false });
		expect(chat.currentEditingMessage.getMID()).toBeUndefined();

		const composer = screen.getByRole('textbox', { name: 'Message #general' });
		await user.type(composer, '@');
		expect(await screen.findByRole('listbox')).toBeInTheDocument();

		const downstreamKeyDown = jest.fn();
		composer.addEventListener('keydown', downstreamKeyDown);

		try {
			pressEscape(composer);

			await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
			expect(composer).toHaveValue('@');
			expect(downstreamKeyDown).not.toHaveBeenCalled();
			expect(onEscape).not.toHaveBeenCalled();
		} finally {
			composer.removeEventListener('keydown', downstreamKeyDown);
		}
	});

	it('should preserve ArrowDown, ArrowUp, Enter, and Tab popup keyboard navigation', async () => {
		const user = userEvent.setup();
		(useComposerPopupOptions as jest.Mock).mockReturnValue([createMentionPopupOption()]);
		const { chat } = renderEditingMessageBox({ editing: false });
		expect(chat.currentEditingMessage.getMID()).toBeUndefined();

		const composer = screen.getByRole('textbox', { name: 'Message #general' });
		await user.type(composer, '@');
		expect(await screen.findByRole('listbox')).toBeInTheDocument();

		await waitFor(() => expect(composer).toHaveAttribute('aria-activedescendant', 'popup-item-alice'));

		// oxlint-disable-next-line testing-library/prefer-user-event
		fireEvent.keyDown(composer, { key: 'ArrowDown', which: 40, keyCode: 40 });
		await waitFor(() => expect(composer).toHaveAttribute('aria-activedescendant', 'popup-item-bob'));

		// oxlint-disable-next-line testing-library/prefer-user-event
		fireEvent.keyDown(composer, { key: 'ArrowUp', which: 38, keyCode: 38 });
		await waitFor(() => expect(composer).toHaveAttribute('aria-activedescendant', 'popup-item-alice'));

		// oxlint-disable-next-line testing-library/prefer-user-event
		fireEvent.keyDown(composer, { key: 'Enter', which: 13, keyCode: 13 });
		await waitFor(() => expect(composer).toHaveValue('@alice '));
		await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());

		await user.type(composer, '@');
		expect(await screen.findByRole('listbox')).toBeInTheDocument();
		await waitFor(() => expect(composer).toHaveAttribute('aria-activedescendant', 'popup-item-alice'));

		// oxlint-disable-next-line testing-library/prefer-user-event
		fireEvent.keyDown(composer, { key: 'Tab', which: 9, keyCode: 9 });
		await waitFor(() => expect(composer).toHaveValue('@alice @alice '));
		await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
	});

	it('should not consume Escape when a preview popup is suspended', async () => {
		const user = userEvent.setup();
		(useComposerPopupOptions as jest.Mock).mockReturnValue([createSuspendedPreviewOption()]);
		const { chat, reset } = renderEditingMessageBox({ resetResult: true });

		const composer = screen.getByRole('textbox', { name: 'Message #general' });
		act(() => chat.composer?.setEditingMode(true));

		await user.type(composer, '/unknown arg');
		expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
		expect(composer).not.toHaveAttribute('aria-controls');

		pressEscape(composer);

		await waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
	});

	it('should not consume Escape when a non-preview emoji popup is suspended', async () => {
		const user = userEvent.setup();
		(useComposerPopupOptions as jest.Mock).mockReturnValue([createSuspendedEmojiPopupOption()]);
		const { chat, reset } = renderEditingMessageBox({ resetResult: true });

		const composer = screen.getByRole('textbox', { name: 'Message #general' });
		act(() => chat.composer?.setEditingMode(true));

		await user.type(composer, 'Hello :)');
		expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
		expect(composer).not.toHaveAttribute('aria-controls');

		pressEscape(composer);

		await waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
	});
});
