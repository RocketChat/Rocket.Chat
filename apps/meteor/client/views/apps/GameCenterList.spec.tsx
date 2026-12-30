import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import type { IGame } from './GameCenter';
import GameCenterList from './GameCenterList';

const mockSetModal = jest.fn();

jest.mock('@rocket.chat/ui-contexts', () => ({
	...jest.requireActual('@rocket.chat/ui-contexts'),
	useSetModal: () => mockSetModal,
}));

jest.mock('./GameCenterInvitePlayersModal', () => () => <div data-testid='invite-players-modal' />);

const sampleGame: IGame = {
	appId: 'app-1',
	name: 'Chess',
	description: 'Play chess',
	icon: 'https://example.com/chess.png',
	location: 'MODAL' as IGame['location'],
	url: 'https://example.com/game',
};

describe('GameCenterList', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('exposes a named game button inside a native row without nesting the invite button', async () => {
		const handleOpenGame = jest.fn();

		render(<GameCenterList handleClose={jest.fn()} handleOpenGame={handleOpenGame} games={[sampleGame]} isLoading={false} />, {
			wrapper: mockAppRoot().build(),
		});

		const row = screen.getByRole('row', { name: /Chess/i });
		const openButton = screen.getByRole('button', { name: 'Chess' });
		const inviteButton = screen.getByRole('button', { name: 'Apps_Game_Center_Invite_Friends' });

		expect(row).not.toHaveAttribute('tabindex');
		expect(openButton).not.toContainElement(inviteButton);

		act(() => {
			openButton.focus();
		});
		expect(openButton).toHaveFocus();
		await userEvent.tab();
		expect(inviteButton).toHaveFocus();

		act(() => {
			openButton.focus();
		});
		expect(openButton).toHaveFocus();
		await userEvent.keyboard('{Shift}{Escape}{ArrowDown}a');

		act(() => {
			inviteButton.focus();
		});
		expect(inviteButton).toHaveFocus();
		await userEvent.keyboard('{Shift}{Escape}{ArrowDown}a');

		expect(handleOpenGame).not.toHaveBeenCalled();
		expect(mockSetModal).not.toHaveBeenCalled();
	});

	it('does not open game when Enter is pressed with a modifier key (Ctrl, Shift, Alt, Meta)', async () => {
		const handleOpenGame = jest.fn();

		render(<GameCenterList handleClose={jest.fn()} handleOpenGame={handleOpenGame} games={[sampleGame]} isLoading={false} />, {
			wrapper: mockAppRoot().build(),
		});

		const openButton = screen.getByRole('button', { name: 'Chess' });
		act(() => {
			openButton.focus();
		});
		expect(openButton).toHaveFocus();

		for (const mod of ['Control', 'Shift', 'Alt', 'Meta']) {
			await userEvent.keyboard(`{${mod}>}{Enter}{/${mod}}`);
		}

		expect(handleOpenGame).not.toHaveBeenCalled();
	});

	it('does not open game when Space is pressed with a modifier key (Ctrl, Shift, Alt, Meta)', async () => {
		const handleOpenGame = jest.fn();

		render(<GameCenterList handleClose={jest.fn()} handleOpenGame={handleOpenGame} games={[sampleGame]} isLoading={false} />, {
			wrapper: mockAppRoot().build(),
		});

		const openButton = screen.getByRole('button', { name: 'Chess' });
		act(() => {
			openButton.focus();
		});
		expect(openButton).toHaveFocus();

		for (const mod of ['Control', 'Shift', 'Alt', 'Meta']) {
			await userEvent.keyboard(`{${mod}>} {/${mod}}`);
		}

		expect(handleOpenGame).not.toHaveBeenCalled();
	});

	it('opens game once each on Enter, Space, button click, and row click', async () => {
		const handleOpenGame = jest.fn();

		render(<GameCenterList handleClose={jest.fn()} handleOpenGame={handleOpenGame} games={[sampleGame]} isLoading={false} />, {
			wrapper: mockAppRoot().build(),
		});

		const openButton = screen.getByRole('button', { name: 'Chess' });
		act(() => {
			openButton.focus();
		});
		await userEvent.keyboard('{Enter}');
		expect(handleOpenGame).toHaveBeenCalledTimes(1);
		expect(handleOpenGame).toHaveBeenLastCalledWith(sampleGame);

		await userEvent.keyboard(' ');
		expect(handleOpenGame).toHaveBeenCalledTimes(2);
		expect(handleOpenGame).toHaveBeenLastCalledWith(sampleGame);

		await userEvent.click(openButton);
		expect(handleOpenGame).toHaveBeenCalledTimes(3);
		expect(handleOpenGame).toHaveBeenLastCalledWith(sampleGame);

		await userEvent.click(screen.getByText('Play chess'));
		expect(handleOpenGame).toHaveBeenCalledTimes(4);
		expect(handleOpenGame).toHaveBeenLastCalledWith(sampleGame);
	});

	it('opens invite modal once per activation without opening game when invite button is activated via keyboard or click', async () => {
		const handleOpenGame = jest.fn();

		render(<GameCenterList handleClose={jest.fn()} handleOpenGame={handleOpenGame} games={[sampleGame]} isLoading={false} />, {
			wrapper: mockAppRoot().build(),
		});

		const inviteButton = screen.getByRole('button', { name: 'Apps_Game_Center_Invite_Friends' });
		act(() => {
			inviteButton.focus();
		});
		await userEvent.keyboard('{Enter}');
		expect(mockSetModal).toHaveBeenCalledTimes(1);

		await userEvent.keyboard(' ');
		expect(mockSetModal).toHaveBeenCalledTimes(2);

		await userEvent.click(inviteButton);
		expect(mockSetModal).toHaveBeenCalledTimes(3);
		expect(handleOpenGame).not.toHaveBeenCalled();
	});
});
