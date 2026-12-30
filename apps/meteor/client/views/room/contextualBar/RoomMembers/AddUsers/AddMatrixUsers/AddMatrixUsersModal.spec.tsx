import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import AddMatrixUsersModal from './AddMatrixUsersModal';

const renderModal = (onSave: () => Promise<void>) =>
	render(
		<AddMatrixUsersModal
			matrixIdVerifiedStatus={new Map([['@carol:example.org', 'VERIFIED']])}
			completeUserList={['@carol:example.org']}
			onClose={jest.fn()}
			onSave={onSave}
		/>,
		{ wrapper: mockAppRoot().build() },
	);

it('should offer to unban when the invite fails because the user is banned', async () => {
	const onSave = jest.fn().mockRejectedValueOnce({ error: 'User is banned from this room', errorType: 'error-user-is-banned' });
	renderModal(onSave);

	await userEvent.click(screen.getByRole('button', { name: 'Yes_continue' }));

	expect(await screen.findByText('User_is_banned_from_room_confirm_unban')).toBeInTheDocument();
	expect(screen.getByRole('checkbox')).toBeInTheDocument();
});

it('should pass the unban confirmation when saving again', async () => {
	const onSave = jest
		.fn()
		.mockRejectedValueOnce({ error: 'User is banned from this room', errorType: 'error-user-is-banned' })
		.mockResolvedValue(undefined);
	renderModal(onSave);

	await userEvent.click(screen.getByRole('button', { name: 'Yes_continue' }));
	await userEvent.click(await screen.findByRole('checkbox'));
	await userEvent.click(screen.getByRole('button', { name: 'Yes_continue' }));

	expect(onSave).toHaveBeenLastCalledWith({ users: ['@carol:example.org'], unbanConfirmed: true });
});

it('should show other invite errors without offering to unban', async () => {
	const onSave = jest.fn().mockRejectedValueOnce({ message: 'Invite failed', errorType: 'error-not-allowed' });
	renderModal(onSave);

	await userEvent.click(screen.getByRole('button', { name: 'Yes_continue' }));

	expect(await screen.findByText('Invite failed')).toBeInTheDocument();
	expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
});
