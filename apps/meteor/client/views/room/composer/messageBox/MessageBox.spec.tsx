import type { IMessage, ISecurityLabel } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import MessageBox from './MessageBox';
import type { createComposerAPI } from './createComposerAPI';
import type { ChatAPI } from '../../../../lib/chats/ChatAPI';
import { chooseSecurityLabel, getChosenSecurityLabel } from '../../../../lib/chats/securityLabelChoices';
import { Messages } from '../../../../stores';
import { useFileUpload } from '../../body/hooks/useFileUpload';
import { useChat } from '../../contexts/ChatContext';
import { useComposerPopupOptions } from '../../contexts/ComposerPopupContext';
import { useRoom, useRoomSubscription } from '../../contexts/RoomContext';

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
		currentEditingMessage: { getMID: () => undefined },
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

	it('refuses a pasted image in a room federated over XMPP (xmpp-server fmn-spiral-6 file-transfer R5)', async () => {
		(useRoom as jest.Mock).mockReturnValue({
			_id: 'rid',
			t: 'c',
			name: 'general',
			xmppFederation: { version: 1, role: 'host-muc', origin: 'rc.tld', muc: 'general@conference.rc.tld' },
		});
		const user = userEvent.setup();
		renderMessageBox(
			jest.fn(),
			jest.fn(() => null),
		);
		const { handleUploadFiles } = (useFileUpload as jest.Mock).mock.results[0].value;

		await user.click(screen.getByRole('textbox', { name: 'Message #general' }));
		const image = new File(['image'], 'image.png', { type: 'image/png' });
		const clipboardData = { items: [{ kind: 'file', type: 'image/png', getAsFile: () => image }], getData: () => '' };
		await user.paste(clipboardData as unknown as DataTransfer);

		expect(handleUploadFiles).not.toHaveBeenCalled();
	});
});

describe('MessageBox security labels', () => {
	const renderLabelled = (securityLabels: object, chat = createChatStub()) => {
		(useRoom as jest.Mock).mockReturnValue({ _id: 'rid', t: 'p', name: 'intel', securityLabels });
		(useChat as jest.Mock).mockReturnValue(chat);

		const root = mockAppRoot()
			.withUserPreference('sendOnEnter', 'normal')
			.withSetting('ABAC_Security_Labels_Enabled', true)
			.withSetting('ABAC_Security_Labels_Required', true)
			.withTranslations('en', 'core', {
				ABAC_Security_Label: 'Security label',
				ABAC_Select_Label: 'Select label',
				ABAC_Select_Label_To_Send: 'Select a security label to send.',
				ABAC_Security_Label_Locked_Quote: 'Security label matches the most restrictive quoted message.',
				ABAC_Security_Label_Locked_Edit: 'Security label from original message cannot be changed.',
				Send: 'Send',
			})
			.withEndpoint('POST', '/v1/rooms.saveDraft', () => null)
			.withEndpoint('GET', '/v1/abac/rooms/:rid/security-labels/options', () => ({
				options: {
					policyId: '1.2.3',
					policyName: 'NORTH SHIELD',
					classifications: [{ lacv: 1, name: 'UNCLASSIFIED', marking: 'NS 1', color: '#2E7D32' }],
					tags: [],
				},
			}))
			.withEndpoint('POST', '/v1/abac/security-labels/describe', ({ label }) => ({
				valid: true,
				marking: { text: `NS ${label.classification}`, fgcolor: 'white', bgcolor: '#C62828' },
				portionMarking: { text: `NS-${label.classification}`, fgcolor: 'white', bgcolor: '#C62828' },
				details: { policyName: 'NORTH SHIELD', tags: [] },
			}));

		render(<MessageBox showFormattingTips={false} onSend={jest.fn()} />, { wrapper: root.build() });
	};

	it('keeps Send disabled, and says why, until a label is picked in a room that requires one', async () => {
		renderLabelled({ enabled: true });

		expect(await screen.findByRole('button', { name: 'Security label' })).toHaveTextContent('Select label');
		await userEvent.type(screen.getByRole('textbox', { name: 'Message #intel' }), 'hello');

		expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
		expect(screen.getByText('Select a security label to send.')).toBeInTheDocument();
	});

	it("shows the room's default label and lets the message go with it", async () => {
		renderLabelled({ enabled: true, defaultLabel: { policyId: '1.2.3', classification: 2, categories: [] } });

		expect(await screen.findByRole('button', { name: 'Security label' })).toHaveTextContent('NS-2');
		await userEvent.type(screen.getByRole('textbox', { name: 'Message #intel' }), 'hello');

		expect(screen.getByRole('button', { name: 'Send' })).toBeEnabled();
	});

	it('drops a label picked before the room turned labels off, so the next message goes without one', async () => {
		chooseSecurityLabel('rid', { policyId: '1.2.3', classification: 2, categories: [] });

		renderLabelled({ enabled: false });

		await waitFor(() => expect(getChosenSecurityLabel('rid')).toBeUndefined());
	});

	it('drops a picked label the room no longer offers', async () => {
		chooseSecurityLabel('rid', { policyId: '1.2.3', classification: 4, categories: [] });

		renderLabelled({ enabled: true });

		await waitFor(() => expect(getChosenSecurityLabel('rid')).toBeUndefined());
		expect(await screen.findByRole('button', { name: 'Security label' })).toHaveTextContent('Select label');
	});

	it('keeps a picked label the room still offers', async () => {
		const picked = { policyId: '1.2.3', classification: 1, categories: [] };
		chooseSecurityLabel('rid', picked);

		renderLabelled({ enabled: true });

		expect(await screen.findByRole('button', { name: 'Security label' })).toHaveTextContent('NS-1');
		expect(getChosenSecurityLabel('rid')).toEqual(picked);
		chooseSecurityLabel('rid', undefined);
	});

	it('shows no label in a room without labels', () => {
		renderLabelled({ enabled: false });

		expect(screen.queryByRole('button', { name: 'Security label' })).not.toBeInTheDocument();
	});

	const labelled = (classification: number, categories: ISecurityLabel['categories'] = []) =>
		({
			_id: `m${classification}`,
			rid: 'rid',
			msg: 'quoted',
			ts: new Date(),
			u: { _id: 'u', username: 'u' },
			securityLabel: { policyId: '1.2.3', classification, categories },
		}) as IMessage;

	it('locks the label to the one covering the quoted messages', async () => {
		const chat = createChatStub();
		renderLabelled({ enabled: true }, chat);
		expect(await screen.findByRole('button', { name: 'Security label' })).toBeInTheDocument();

		await act(async () => {
			chat.composer?.quoteMessage(labelled(2));
			chat.composer?.quoteMessage(labelled(4));
		});

		const chip = screen.getByRole('button', { name: 'Security label' });
		await waitFor(() => expect(chip).toHaveTextContent('NS-4'));
		expect(chip).toBeDisabled();
		expect(chip).toHaveAttribute('title', 'Security label matches the most restrictive quoted message.');
	});

	it('holds sending when the quoted messages are releasable to no one in common', async () => {
		const chat = createChatStub();
		renderLabelled({ enabled: true }, chat);
		expect(await screen.findByRole('button', { name: 'Security label' })).toBeInTheDocument();
		const releasableTo = (lacv: string) => [{ tagSetId: '1.2', tagType: 'permissive' as const, lacv }];

		await act(async () => {
			chat.composer?.quoteMessage(labelled(2, releasableTo('1')));
			chat.composer?.quoteMessage({ ...labelled(3, releasableTo('2')), _id: 'other' });
		});

		expect(await screen.findByText('error-security-label-quote-not-allowed')).toBeInTheDocument();
	});

	it('shows the label of the message being edited, which cannot be changed', async () => {
		const chat = createChatStub();
		const edited = labelled(2);
		Messages.state.store(edited);
		chat.currentEditingMessage.getMID = () => edited._id;
		renderLabelled({ enabled: true, defaultLabel: { policyId: '1.2.3', classification: 4, categories: [] } }, chat);
		expect(await screen.findByRole('button', { name: 'Security label' })).toBeInTheDocument();

		await act(async () => chat.composer?.setEditingMode(true));

		const chip = screen.getByRole('button', { name: 'Security label' });
		await waitFor(() => expect(chip).toHaveTextContent('NS-2'));
		expect(chip).toBeDisabled();
		expect(chip).toHaveAttribute('title', 'Security label from original message cannot be changed.');
		Messages.state.delete(edited._id);
	});
});
