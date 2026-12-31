import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import InviteRow from './InviteRow';

const baseInvite = {
	_id: 'invite-id',
	days: 1,
	maxUses: 5,
	uses: 1,
	userId: 'user-id',
	createdAt: '2026-01-01T00:00:00.000Z',
	expires: '2026-01-02T00:00:00.000Z',
	_updatedAt: '2026-01-01T00:00:00.000Z',
};

const renderRow = (onRemove: jest.Mock, removeInvite = jest.fn(async () => true)) =>
	render(
		<table>
			<tbody>
				<InviteRow {...baseInvite} onRemove={onRemove} />
			</tbody>
		</table>,
		{ wrapper: mockAppRoot().withEndpoint('DELETE', '/v1/removeInvite/:_id', removeInvite).build() },
	);

describe('InviteRow', () => {
	it('renders the remove button with an accessible name and tooltip', () => {
		renderRow(jest.fn());

		const removeButton = screen.getByRole('button', { name: 'Remove' });
		expect(removeButton).toHaveAttribute('title', 'Remove');
	});

	it('calls onRemove when the remove button is clicked', async () => {
		const onRemove = jest.fn();
		renderRow(onRemove);

		await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
		expect(onRemove).toHaveBeenCalledTimes(1);
	});
});
