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

	it('does not open game or invite modal on non-activation keys (Tab, Shift, Escape, ArrowDown, Ctrl+Enter)', async () => {
		const handleOpenGame = jest.fn();

		render(<GameCenterList handleClose={jest.fn()} handleOpenGame={handleOpenGame} games={[sampleGame]} isLoading={false} />, {
			wrapper: mockAppRoot().build(),
		});

		const row = screen.getByRole('row', { name: /Chess/i });
		const inviteButton = screen.getByRole('button', { name: 'Apps_Game_Center_Invite_Friends' });

		act(() => { row.focus(); });
		expect(row).toHaveFocus();
		await userEvent.tab();
		expect(inviteButton).toHaveFocus();

		act(() => { row.focus(); });
		expect(row).toHaveFocus();
		await userEvent.keyboard('{Shift}{Escape}{ArrowDown}a{Control>}{Enter}{/Control}');

		act(() => { inviteButton.focus(); });
		expect(inviteButton).toHaveFocus();
		await userEvent.keyboard('{Shift}{Escape}{ArrowDown}a');

		expect(handleOpenGame).not.toHaveBeenCalled();
		expect(mockSetModal).not.toHaveBeenCalled();
	});

	it('opens game once each on Enter, Space, and row click', async () => {
		const handleOpenGame = jest.fn();

		render(<GameCenterList handleClose={jest.fn()} handleOpenGame={handleOpenGame} games={[sampleGame]} isLoading={false} />, {
			wrapper: mockAppRoot().build(),
		});

		const row = screen.getByRole('row', { name: /Chess/i });
		act(() => { row.focus(); });
		await userEvent.keyboard('{Enter}');
		expect(handleOpenGame).toHaveBeenCalledTimes(1);
		expect(handleOpenGame).toHaveBeenLastCalledWith(sampleGame);

		await userEvent.keyboard(' ');
		expect(handleOpenGame).toHaveBeenCalledTimes(2);
		expect(handleOpenGame).toHaveBeenLastCalledWith(sampleGame);

		await userEvent.click(row);
		expect(handleOpenGame).toHaveBeenCalledTimes(3);
		expect(handleOpenGame).toHaveBeenLastCalledWith(sampleGame);
	});

	it('opens invite modal once per activation without opening game when invite button is activated via keyboard or click', async () => {
		const handleOpenGame = jest.fn();

		render(<GameCenterList handleClose={jest.fn()} handleOpenGame={handleOpenGame} games={[sampleGame]} isLoading={false} />, {
			wrapper: mockAppRoot().build(),
		});

		const inviteButton = screen.getByRole('button', { name: 'Apps_Game_Center_Invite_Friends' });
		act(() => { inviteButton.focus(); });
		await userEvent.keyboard('{Enter}');
		expect(mockSetModal).toHaveBeenCalledTimes(1);

		await userEvent.keyboard(' ');
		expect(mockSetModal).toHaveBeenCalledTimes(2);

		await userEvent.click(inviteButton);
		expect(mockSetModal).toHaveBeenCalledTimes(3);
		expect(handleOpenGame).not.toHaveBeenCalled();
	});
});
