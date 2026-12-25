import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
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

		const row = screen.getByRole('button', { name: /Chess/i });
		const inviteButton = screen.getByRole('button', { name: 'Apps_Game_Center_Invite_Friends' });

		row.focus();
		await userEvent.tab();
		await userEvent.keyboard('{Shift}{Escape}{ArrowDown}a{Control>}{Enter}{/Control}');

		inviteButton.focus();
		await userEvent.keyboard('{Shift}{Escape}{ArrowDown}a');

		expect(handleOpenGame).not.toHaveBeenCalled();
		expect(mockSetModal).not.toHaveBeenCalled();
	});

	it('opens game on Enter and Space keys and on row click', async () => {
		const handleOpenGame = jest.fn();

		render(<GameCenterList handleClose={jest.fn()} handleOpenGame={handleOpenGame} games={[sampleGame]} isLoading={false} />, {
			wrapper: mockAppRoot().build(),
		});

		const row = screen.getByRole('button', { name: /Chess/i });
		row.focus();
		await userEvent.keyboard('{Enter}');
		await userEvent.keyboard(' ');
		await userEvent.click(row);

		expect(handleOpenGame).toHaveBeenCalledTimes(3);
		expect(handleOpenGame).toHaveBeenCalledWith(sampleGame);
	});

	it('opens invite modal without opening game when invite button is clicked or activated via keyboard', async () => {
		const handleOpenGame = jest.fn();

		render(<GameCenterList handleClose={jest.fn()} handleOpenGame={handleOpenGame} games={[sampleGame]} isLoading={false} />, {
			wrapper: mockAppRoot().build(),
		});

		const inviteButton = screen.getByRole('button', { name: 'Apps_Game_Center_Invite_Friends' });
		inviteButton.focus();
		await userEvent.keyboard('{Enter}');
		await userEvent.keyboard(' ');
		await userEvent.click(inviteButton);

		expect(mockSetModal).toHaveBeenCalledTimes(3);
		expect(handleOpenGame).not.toHaveBeenCalled();
	});
});
