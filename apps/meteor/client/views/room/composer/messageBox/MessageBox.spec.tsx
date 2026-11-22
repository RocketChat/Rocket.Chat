import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';

import type { ChatAPI, UploadsAPI } from '../../../../lib/chats/ChatAPI';
import { useFileUpload } from '../../body/hooks/useFileUpload';
import { useChat } from '../../contexts/ChatContext';
import { useComposerPopupOptions } from '../../contexts/ComposerPopupContext';
import { useRoom, useRoomSubscription } from '../../contexts/RoomContext';
import type { createComposerAPI } from './createComposerAPI';
import MessageBox from './MessageBox';
import { scheduledMessageEditing } from './ScheduleMessage/useScheduledMessageEditing';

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

const renderMessageBox = (
	onSend: jest.Mock,
	endpointHandler: jest.Mock,
	root = mockAppRoot(),
	props: Partial<ComponentProps<typeof MessageBox>> = {},
) => {
	const chat = createChatStub();

	(useChat as jest.Mock).mockReturnValue(chat);

	const view = render(<MessageBox showFormattingTips={false} onSend={onSend} {...props} />, {
		wrapper: root.withUserPreference('sendOnEnter', 'normal').withEndpoint('POST', '/v1/rooms.saveDraft', endpointHandler).build(),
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

describe('MessageBox send button', () => {
	it('turns the send pair primary while there is text to send', async () => {
		renderMessageBox(
			jest.fn(),
			jest.fn(),
			mockAppRoot()
				.withSetting('Message_Scheduling_Enabled', true)
				.withSetting('Accounts_AllowFeaturePreview', true)
				.withUserPreference('featuresPreview', [{ name: 'messageScheduling', value: true }])
				.withPermission('schedule-message')
				.withExperimentalEndpoint('GET', '/experimental/scheduledMessages.list', () => ({
					scheduledMessages: [],
				})),
		);
		const pair = screen.getByRole('group', { name: 'Send' });
		expect(pair).not.toHaveClass('rcx-split-button--primary');

		await userEvent.type(screen.getByRole('textbox', { name: 'Message #general' }), 'hello');

		expect(pair).toHaveClass('rcx-split-button--primary');
	});
});

describe('MessageBox scheduled edit', () => {
	it('does not load the previous message into the composer while a scheduled message is being edited', async () => {
		const onNavigateToPreviousMessage = jest.fn();
		renderMessageBox(jest.fn(), jest.fn(), mockAppRoot(), { onNavigateToPreviousMessage });
		act(() => scheduledMessageEditing.start({ rid: 'rid' }, { scheduledMessageId: 's1', msg: '' }));

		await userEvent.click(screen.getByRole('textbox', { name: 'Message #general' }));
		await userEvent.keyboard('{ArrowUp}');

		expect(onNavigateToPreviousMessage).not.toHaveBeenCalled();
		act(() => scheduledMessageEditing.stop({ rid: 'rid' }));
	});

	describe('with a draft in the composer', () => {
		const savedUpload = { id: 'f1', fileName: 'a.png', fileType: 'image/png', fileSize: 3, url: '/f1', expiresAt: Date.now() + 3_600_000 };
		const savedUploads = () => JSON.parse(localStorage.getItem('composer_uploads__rid') ?? '[]').map(({ id }: { id: string }) => id);
		const composerInput = () => screen.getByRole('textbox', { name: 'Message #general' });
		let uploads: UploadsAPI | undefined;

		const visitRoom = () => {
			const view = renderMessageBox(
				jest.fn(),
				jest.fn(() => null),
			);
			uploads = view.chat.composer?.uploads;
			act(() => uploads?.attach());
			return view;
		};

		const leaveRoom = ({ unmount }: ReturnType<typeof visitRoom>) => {
			unmount();
			act(() => uploads?.detach());
		};

		const editWithDraft = () => {
			localStorage.setItem('messagebox_rid', 'my draft');
			localStorage.setItem('composer_uploads__rid', JSON.stringify([savedUpload]));
			const view = visitRoom();
			act(() => scheduledMessageEditing.start({ rid: 'rid' }, { scheduledMessageId: 's1', msg: 'scheduled text' }));
			act(() => jest.advanceTimersByTime(300));
			return view;
		};

		beforeEach(() => {
			jest.useFakeTimers();
		});

		afterEach(() => {
			act(() => uploads?.detach());
			act(() => scheduledMessageEditing.stop({ rid: 'rid' }));
			jest.useRealTimers();
		});

		it('keeps the saved draft as it was, so a reload during the edit gives it back', () => {
			editWithDraft();

			expect(composerInput()).toHaveValue('scheduled text');
			expect(uploads?.get()).toEqual([]);
			expect(localStorage.getItem('messagebox_rid')).toBe('my draft');
			expect(savedUploads()).toEqual(['f1']);
		});

		it('still has the draft and its file when the room is visited again after the edit', () => {
			const view = editWithDraft();
			// The composer listens for `which`, which userEvent does not set.
			// oxlint-disable-next-line testing-library/prefer-user-event
			fireEvent.keyDown(composerInput(), { key: 'Escape', which: 27, keyCode: 27 });
			act(() => jest.advanceTimersByTime(300));
			expect(uploads?.get()).toEqual([expect.objectContaining({ id: 'f1' })]);

			leaveRoom(view);
			visitRoom();

			expect(composerInput()).toHaveValue('my draft');
			expect(uploads?.get()).toEqual([expect.objectContaining({ id: 'f1' })]);
		});
	});
});
