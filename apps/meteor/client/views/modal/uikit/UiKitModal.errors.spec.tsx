import { mockAppRoot } from '@rocket.chat/mock-providers';
import { ActionManagerContext } from '@rocket.chat/ui-contexts';
import type * as UiKit from '@rocket.chat/ui-kit';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ContextType } from 'react';

import UiKitModal from './UiKitModal';

jest.mock('../../../lib/getURL', () => ({ getURL: (path: string) => path }));
jest.mock('../../../lib/RoomManager', () => ({ useOpenedRoom: () => 'GENERAL' }));

const on = jest.fn();
const emitInteraction = jest.fn(async () => undefined);

const actionManager = {
	emitInteraction,
	on,
	off: jest.fn(),
	disposeView: jest.fn(),
	clearModals: jest.fn(),
} as unknown as ContextType<typeof ActionManagerContext>;

const plainText = (text: string) => ({ type: 'plain_text', text }) as const;

const textInput = (label: string, actionId: string): UiKit.InputBlock => ({
	type: 'input',
	appId: 'app',
	blockId: actionId,
	label: plainText(label),
	element: { type: 'plain_text_input', appId: 'app', blockId: actionId, actionId },
});

const view: UiKit.ModalView = {
	id: 'view-id',
	appId: 'app',
	title: plainText('Form'),
	submit: { type: 'button', appId: 'app', blockId: 'submit', actionId: 'submit', text: plainText('Save') },
	close: { type: 'button', appId: 'app', blockId: 'close', actionId: 'close', text: plainText('Cancel') },
	blocks: [textInput('Name', 'name'), textInput('Notes', 'notes')],
};

const renderModal = () =>
	render(<UiKitModal key={view.id} initialView={view} />, {
		wrapper: mockAppRoot()
			.wrap((children) => <ActionManagerContext.Provider value={actionManager}>{children}</ActionManagerContext.Provider>)
			.build(),
	});

const receive = (interaction: Record<string, unknown>) => {
	const [, handleUpdate] = on.mock.calls.find(([viewId]) => viewId === view.id) ?? [];
	act(() => handleUpdate({ appId: view.appId, viewId: view.id, ...interaction }));
};

const receiveErrors = (errors: Record<string, string>) => receive({ type: 'errors', errors });

let modalRoot: HTMLElement;

beforeEach(() => {
	jest.clearAllMocks();
	modalRoot = document.createElement('div');
	modalRoot.id = 'modal-root';
	document.body.appendChild(modalRoot);
});

afterEach(() => {
	modalRoot.remove();
});

it('clears the error of the field the user changes and keeps the focus on it', async () => {
	renderModal();
	receiveErrors({ notes: 'Notes are required' });
	expect(screen.getByText('Notes are required')).toBeInTheDocument();

	const notes = screen.getByRole('textbox', { name: 'Notes' });
	await userEvent.type(notes, 'Done');

	expect(screen.queryByText('Notes are required')).not.toBeInTheDocument();
	expect(notes).toHaveFocus();
	expect(notes).toHaveValue('Done');
});

it('keeps the errors of the other fields', async () => {
	renderModal();
	receiveErrors({ name: 'Name is required', notes: 'Notes are required' });

	await userEvent.type(screen.getByRole('textbox', { name: 'Notes' }), 'Done');

	expect(screen.getByText('Name is required')).toBeInTheDocument();
	expect(screen.queryByText('Notes are required')).not.toBeInTheDocument();
});

it('drops the errors of the previous submit when the user submits again', async () => {
	renderModal();
	receiveErrors({ name: 'Name is required', notes: 'Notes are required' });

	await userEvent.type(screen.getByRole('textbox', { name: 'Notes' }), 'Done');
	await userEvent.click(screen.getByRole('button', { name: 'Save' }));
	receive({ type: 'modal.update', view });

	expect(emitInteraction).toHaveBeenCalledWith('app', expect.objectContaining({ type: 'viewSubmit' }));
	expect(screen.queryByText('Name is required')).not.toBeInTheDocument();
});

it('keeps the errors when the app updates the view without a submit', () => {
	renderModal();
	receiveErrors({ name: 'Name is required' });
	receive({ type: 'modal.update', view });

	expect(screen.getByText('Name is required')).toBeInTheDocument();
});
