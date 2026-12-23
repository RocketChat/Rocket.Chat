import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import CreateDirectMessage from './CreateDirectMessage';

jest.mock('../../../lib/rooms/roomCoordinator', () => ({}));

const peer = '@alice:remote.test';
const setup = () => {
	const create = jest.fn().mockResolvedValue({ room: { rid: 'dm' } });
	const wrapper = mockAppRoot()
		.withJohnDoe()
		.withSetting('DirectMesssage_maxUsers', 5)
		.withSetting('Federation_Service_Enabled', true)
		.withSetting('Federation_Service_Join_Encrypted_Rooms', true)
		.withSetting('UI_Use_Real_Name', true)
		.withEndpoint(
			'GET',
			'/v1/users.autocomplete',
			jest.fn().mockResolvedValue({
				items: [
					{ name: 'Alice', username: peer, federated: true },
					{ name: 'Sam', username: 'sam' },
				],
			}),
		)
		.withEndpoint('POST', '/v1/dm.create', create)
		.build();
	render(<CreateDirectMessage onClose={jest.fn()} />, { wrapper });
	return { input: screen.getByRole('combobox'), create };
};

it('focuses the people field on empty submit and keeps the membership limit alongside the live encryption hint', async () => {
	const { input, create } = setup();
	await userEvent.click(screen.getByRole('button', { name: 'Create' }));
	expect(await screen.findByText('Direct_message_creation_error')).toBeVisible();
	expect(input).toHaveFocus();
	await userEvent.click(input);
	await userEvent.click(await screen.findByRole('option', { name: 'alice:remote.test' }));
	expect(input).not.toHaveFocus();
	const hint = screen.getByText(/Federation_Matrix_New_dm_hint/);
	expect(hint).toHaveAttribute('aria-live', 'polite');
	expect(hint).toHaveTextContent('Direct_message_creation_description_hint');
	await userEvent.click(input);
	await userEvent.click(await screen.findByRole('option', { name: 'sam' }));
	expect(hint).toHaveTextContent('Federation_Matrix_Group_dm_hint');
	expect(hint).not.toHaveTextContent('Federation_Matrix_New_dm_hint');
	expect(create).not.toHaveBeenCalled();
});

it('does not silently send to a previous selection while the typed recipient is unresolved', async () => {
	const { input, create } = setup();
	await userEvent.click(input);
	await userEvent.click(await screen.findByRole('option', { name: 'sam' }));
	expect(screen.queryByText(/Federation_Matrix_New_dm_hint/)).not.toBeInTheDocument();
	await userEvent.type(input, 'no_match');
	await userEvent.keyboard('{Enter}');
	expect(create).not.toHaveBeenCalled();
	await userEvent.clear(input);
	await userEvent.click(screen.getByRole('button', { name: 'Create' }));
	await waitFor(() => expect(create).toHaveBeenCalledWith({ usernames: 'sam' }));
});
