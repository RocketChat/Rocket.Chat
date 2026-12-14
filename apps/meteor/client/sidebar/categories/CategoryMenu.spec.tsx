import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import userEvent from '@testing-library/user-event';

import CategoryMenu from './CategoryMenu';

jest.mock('./hooks/useCategoryModals', () => ({
	useCategoryModals: () => ({ openCreate: jest.fn(), openManage: jest.fn(), openDelete: jest.fn() }),
}));

const defaultProps = {
	showUnreads: false,
	keepUnreadsOnTop: false,
	canMoveUp: true,
	canMoveDown: true,
	onMoveUp: jest.fn(),
	onMoveDown: jest.fn(),
};

const renderOptions = {
	wrapper: mockAppRoot()
		.withJohnDoe()
		.withTranslations('en', 'core', {
			Options: 'Options',
			Move_up: 'Move up',
			Move_down: 'Move down',
			Unreads: 'Unreads',
			Always_display: 'Always display',
			Keep_on_top: 'Keep on top',
		})
		.build(),
};

const openMenu = async () => userEvent.click(screen.getByRole('button', { name: 'Options' }));

it('should offer both reordering and unread options on a group that can be reordered', async () => {
	render(<CategoryMenu groupKey='Channels' {...defaultProps} />, renderOptions);

	await openMenu();

	expect(await screen.findByRole('menuitem', { name: 'Move up' })).toBeInTheDocument();
	expect(screen.getByRole('menuitem', { name: 'Move down' })).toBeInTheDocument();
	expect(screen.getByRole('menuitemcheckbox', { name: /Always display/ })).toBeInTheDocument();
	expect(screen.getByRole('menuitemcheckbox', { name: /Keep on top/ })).toBeInTheDocument();
});

it('should offer only the unread options on a dynamic group, which cannot be reordered', async () => {
	render(<CategoryMenu groupKey='Open_Livechats' {...defaultProps} />, renderOptions);

	await openMenu();

	expect(await screen.findByRole('menuitemcheckbox', { name: /Always display/ })).toBeInTheDocument();
	expect(screen.getByRole('menuitemcheckbox', { name: /Keep on top/ })).toBeInTheDocument();
	expect(screen.queryByRole('menuitem', { name: 'Move up' })).not.toBeInTheDocument();
	expect(screen.queryByRole('menuitem', { name: 'Move down' })).not.toBeInTheDocument();
});

it('should read the reordering options as commands, with no checked state', async () => {
	render(<CategoryMenu groupKey='Channels' {...defaultProps} />, renderOptions);

	await openMenu();

	expect(await screen.findByRole('menuitem', { name: 'Move up' })).not.toHaveAttribute('aria-checked');
	expect(screen.getByRole('menuitem', { name: 'Move down' })).not.toHaveAttribute('aria-checked');
});

it('should close the menu after moving the group', async () => {
	const onMoveUp = jest.fn();
	render(<CategoryMenu groupKey='Channels' {...defaultProps} onMoveUp={onMoveUp} />, renderOptions);

	await openMenu();
	await userEvent.click(await screen.findByRole('menuitem', { name: 'Move up' }));

	expect(onMoveUp).toHaveBeenCalledTimes(1);
	expect(screen.queryByRole('menu')).not.toBeInTheDocument();
});

it('should announce each unread option as on or off', async () => {
	render(<CategoryMenu groupKey='Channels' {...defaultProps} showUnreads keepUnreadsOnTop={false} />, renderOptions);

	await openMenu();

	expect(await screen.findByRole('menuitemcheckbox', { name: /Always display/ })).toHaveAttribute('aria-checked', 'true');
	expect(screen.getByRole('menuitemcheckbox', { name: /Keep on top/ })).toHaveAttribute('aria-checked', 'false');
});

it('should announce the unread options as off and disabled while the Unread group holds every unread room', async () => {
	render(<CategoryMenu groupKey='Channels' {...defaultProps} showUnreads keepUnreadsOnTop />, {
		wrapper: mockAppRoot()
			.withJohnDoe()
			.withUserPreference('sidebarShowUnread', true)
			.withTranslations('en', 'core', {
				Options: 'Options',
				Unreads: 'Unreads',
				Always_display: 'Always display',
				Keep_on_top: 'Keep on top',
			})
			.build(),
	});

	await openMenu();

	const alwaysDisplay = await screen.findByRole('menuitemcheckbox', { name: /Always display/ });
	const keepOnTop = screen.getByRole('menuitemcheckbox', { name: /Keep on top/ });
	expect(alwaysDisplay).toHaveAttribute('aria-checked', 'false');
	expect(alwaysDisplay).toHaveAttribute('aria-disabled', 'true');
	expect(keepOnTop).toHaveAttribute('aria-checked', 'false');
	expect(keepOnTop).toHaveAttribute('aria-disabled', 'true');
});
