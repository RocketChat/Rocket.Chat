import { mockAppRoot } from '@rocket.chat/mock-providers';
import { composeStories } from '@storybook/react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { axe } from 'jest-axe';

import type { ChatAPI } from '../../../../lib/chats/ChatAPI';
import { useFileUpload } from '../../body/hooks/useFileUpload';
import { useChat } from '../../contexts/ChatContext';
import { useComposerPopupOptions } from '../../contexts/ComposerPopupContext';
import { useRoom, useRoomSubscription } from '../../contexts/RoomContext';
import RichTextMessageBox from './RichTextMessageBox';
import * as stories from './RichTextMessageBox.stories';

jest.mock('../../../../lib/rooms/roomCoordinator', () => ({
	roomCoordinator: { getRoomDirectives: () => ({ canSendMessage: () => true }) },
}));
jest.mock('../../../../lib/getURL', () => ({ getURL: (url: string) => url }));
jest.mock('../../hooks/useE2EERoomState', () => ({ useE2EERoomState: jest.fn() }));
jest.mock('../../contexts/ChatContext', () => ({ useChat: jest.fn() }));
jest.mock('../../contexts/RoomContext', () => ({ useRoom: jest.fn(), useRoomSubscription: jest.fn() }));
jest.mock('../../contexts/ComposerPopupContext', () => ({ useComposerPopupOptions: jest.fn() }));
jest.mock('../../body/hooks/useFileUpload', () => ({ useFileUpload: jest.fn() }));

const testCases = Object.values(composeStories(stories)).map((Story) => [Story.storyName || 'Story', Story]);

test.each(testCases)('%s should have no a11y violations', async (_storyname, Story) => {
	const { container } = render(<Story />);

	const results = await axe(container);
	expect(results).toHaveNoViolations();
});

describe('RichTextMessageBox composer popup Escape', () => {
	const originalScrollIntoView = Element.prototype.scrollIntoView;
	const originalInnerTextDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'innerText');

	beforeAll(() => {
		Element.prototype.scrollIntoView = jest.fn();
		// jsdom does not implement HTMLElement.prototype.innerText, which RichTextComposer relies on.
		Object.defineProperty(HTMLElement.prototype, 'innerText', {
			configurable: true,
			get() {
				return this.textContent ?? '';
			},
			set(value: string) {
				this.textContent = value;
			},
		});
	});

	afterAll(() => {
		Element.prototype.scrollIntoView = originalScrollIntoView;
		if (originalInnerTextDescriptor) {
			Object.defineProperty(HTMLElement.prototype, 'innerText', originalInnerTextDescriptor);
		} else {
			delete (HTMLElement.prototype as { innerText?: string }).innerText;
		}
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

	const renderEditingRichTextMessageBox = ({
		editing = true,
		resetResult = true,
		onEscape = jest.fn(),
	}: { editing?: boolean; resetResult?: boolean; onEscape?: jest.Mock } = {}) => {
		const reset = jest.fn(async () => resetResult);
		const cancel = jest.fn(async () => undefined);
		const stop = jest.fn(async () => undefined);
		const chat = {
			composer: undefined as ChatAPI['composer'],
			setComposerAPI: (composer?: ChatAPI['composer']) => {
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
		} as unknown as ChatAPI;

		(useChat as jest.Mock).mockReturnValue(chat);

		const view = render(<RichTextMessageBox showFormattingTips={false} onSend={jest.fn()} onEscape={onEscape} />, {
			wrapper: mockAppRoot()
				.withUserPreference('sendOnEnter', 'normal')
				.withEndpoint('POST', '/v1/rooms.saveDraft', () => null)
				.build(),
		});

		return { chat, reset, cancel, stop, onEscape, ...view };
	};

	const setComposerTextAndInput = (composer: HTMLElement, chat: ChatAPI, text: string) => {
		act(() => {
			chat.composer?.setText(text, { selection: { start: text.length, end: text.length } });
		});
		// oxlint-disable-next-line testing-library/prefer-user-event -- trigger popup evaluation after programmatic setText
		fireEvent.keyUp(composer, { key: text.slice(-1) || 'a' });
	};

	const pressEscape = (element: HTMLElement) => {
		// The popup and composer listeners inspect `which: 27`, which userEvent does not always populate.
		// oxlint-disable-next-line testing-library/prefer-user-event
		fireEvent.keyDown(element, { key: 'Escape', code: 'Escape', which: 27, keyCode: 27 });
		// oxlint-disable-next-line testing-library/prefer-user-event
		fireEvent.keyUp(element, { key: 'Escape', code: 'Escape', which: 27, keyCode: 27 });
	};

	it('should close only the popup on the first Escape while editing and not reopen on keyup', async () => {
		(useComposerPopupOptions as jest.Mock).mockReturnValue([createMentionPopupOption()]);
		const { chat, reset, cancel, stop } = renderEditingRichTextMessageBox({ resetResult: true });

		const composer = screen.getByRole('textbox', { name: 'Message #general' });
		act(() => chat.composer?.setEditingMode(true));
		setComposerTextAndInput(composer, chat, 'Original @');
		expect(await screen.findByRole('listbox')).toBeInTheDocument();

		pressEscape(composer);

		await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
		expect(chat.composer?.text).toBe('Original @');
		expect(chat.composer?.editing.get()).toBe(true);
		expect(reset).not.toHaveBeenCalled();
		expect(cancel).not.toHaveBeenCalled();
		expect(stop).not.toHaveBeenCalled();
	});

	it('should preserve the three-Escape edit sequence: close popup, reset, then exit editing', async () => {
		(useComposerPopupOptions as jest.Mock).mockReturnValue([createMentionPopupOption()]);
		const { chat, reset, cancel, stop } = renderEditingRichTextMessageBox({ resetResult: true });
		reset.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

		const composer = screen.getByRole('textbox', { name: 'Message #general' });
		act(() => chat.composer?.setEditingMode(true));
		setComposerTextAndInput(composer, chat, 'Original @');
		expect(await screen.findByRole('listbox')).toBeInTheDocument();

		pressEscape(composer);
		await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
		expect(chat.composer?.text).toBe('Original @');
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
		const { chat, reset, cancel, stop } = renderEditingRichTextMessageBox({ resetResult: false });

		const composer = screen.getByRole('textbox', { name: 'Message #general' });
		act(() => chat.composer?.setEditingMode(true));

		pressEscape(composer);

		await waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
		await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
		await waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
	});

	it('should close the popup, stop Escape propagation, and not call onEscape when not editing', async () => {
		(useComposerPopupOptions as jest.Mock).mockReturnValue([createMentionPopupOption()]);
		const { chat, onEscape } = renderEditingRichTextMessageBox({ editing: false });
		expect(chat.currentEditingMessage.getMID()).toBeUndefined();

		const composer = screen.getByRole('textbox', { name: 'Message #general' });
		setComposerTextAndInput(composer, chat, '@');
		expect(await screen.findByRole('listbox')).toBeInTheDocument();

		const downstreamKeyDown = jest.fn();
		composer.addEventListener('keydown', downstreamKeyDown);

		try {
			pressEscape(composer);

			await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
			expect(chat.composer?.text).toBe('@');
			expect(downstreamKeyDown).not.toHaveBeenCalled();
			expect(onEscape).not.toHaveBeenCalled();
		} finally {
			composer.removeEventListener('keydown', downstreamKeyDown);
		}
	});

	it('should preserve ArrowDown, ArrowUp, Enter, and Tab popup keyboard navigation', async () => {
		(useComposerPopupOptions as jest.Mock).mockReturnValue([createMentionPopupOption()]);
		const { chat } = renderEditingRichTextMessageBox({ editing: false });
		expect(chat.currentEditingMessage.getMID()).toBeUndefined();

		const composer = screen.getByRole('textbox', { name: 'Message #general' });
		setComposerTextAndInput(composer, chat, '@');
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
		await waitFor(() => expect(chat.composer?.text).toBe('@alice '));
		await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());

		act(() => chat.composer?.clear());
		setComposerTextAndInput(composer, chat, '@');
		expect(await screen.findByRole('listbox')).toBeInTheDocument();
		await waitFor(() => expect(composer).toHaveAttribute('aria-activedescendant', 'popup-item-alice'));

		// oxlint-disable-next-line testing-library/prefer-user-event
		fireEvent.keyDown(composer, { key: 'ArrowDown', which: 40, keyCode: 40 });
		await waitFor(() => expect(composer).toHaveAttribute('aria-activedescendant', 'popup-item-bob'));

		// oxlint-disable-next-line testing-library/prefer-user-event
		fireEvent.keyDown(composer, { key: 'Tab', which: 9, keyCode: 9 });
		await waitFor(() => expect(chat.composer?.text).toBe('@bob '));
		await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
	});

	it('should not consume Escape when a preview popup is suspended', async () => {
		(useComposerPopupOptions as jest.Mock).mockReturnValue([createSuspendedPreviewOption()]);
		const { chat, reset } = renderEditingRichTextMessageBox({ resetResult: true });

		const composer = screen.getByRole('textbox', { name: 'Message #general' });
		act(() => chat.composer?.setEditingMode(true));
		setComposerTextAndInput(composer, chat, '/unknown arg');
		expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
		expect(composer).not.toHaveAttribute('aria-controls');

		pressEscape(composer);

		await waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
	});

	it('should not consume Escape when a non-preview emoji popup is suspended', async () => {
		(useComposerPopupOptions as jest.Mock).mockReturnValue([createSuspendedEmojiPopupOption()]);
		const { chat, reset } = renderEditingRichTextMessageBox({ resetResult: true });

		const composer = screen.getByRole('textbox', { name: 'Message #general' });
		act(() => chat.composer?.setEditingMode(true));
		setComposerTextAndInput(composer, chat, 'Hello :)');
		expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
		expect(composer).not.toHaveAttribute('aria-controls');

		pressEscape(composer);

		await waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
	});
});
