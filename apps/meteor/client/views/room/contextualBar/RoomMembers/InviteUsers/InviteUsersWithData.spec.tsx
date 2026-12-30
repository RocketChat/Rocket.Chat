import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import InviteUsersWithData from './InviteUsersWithData';

it('should keep invite links separate for rooms with the same invite settings', async () => {
	const wrapper = mockAppRoot()
		.withEndpoint('POST', '/v1/findOrCreateInvite', ({ rid, days, maxUses }) => ({
			_id: rid,
			rid,
			days,
			maxUses,
			userId: 'user',
			createdAt: '2026-01-01T00:00:00.000Z',
			_updatedAt: '2026-01-01T00:00:00.000Z',
			expires: null,
			uses: 0,
			url: `https://example.com/invite/${rid}`,
		}))
		.build();

	const { unmount } = render(<InviteUsersWithData rid='first' onClickBack={jest.fn()} />, { wrapper });
	expect(await screen.findByDisplayValue('https://example.com/invite/first')).toBeInTheDocument();
	unmount();

	render(<InviteUsersWithData rid='second' onClickBack={jest.fn()} />, { wrapper });

	expect(screen.queryByDisplayValue('https://example.com/invite/first')).not.toBeInTheDocument();
	expect(await screen.findByDisplayValue('https://example.com/invite/second')).toBeInTheDocument();
});
