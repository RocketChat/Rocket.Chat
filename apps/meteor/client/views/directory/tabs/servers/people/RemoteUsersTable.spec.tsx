import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import RemoteUsersTable from './RemoteUsersTable';

describe('RemoteUsersTable (fmn-spiral-6 remote-rooms R6)', () => {
	it('R6: lists each user found with the columns the server reported, and messages them', async () => {
		const onMessage = jest.fn();
		render(
			<RemoteUsersTable
				results={{
					service: 'remote.tld',
					columns: [{ var: 'nick' }, { var: 'org', label: 'Organisation' }],
					users: [{ jid: 'ada@remote.tld', fields: { nick: 'ada', org: 'Navy' } }],
				}}
				onMessage={onMessage}
			/>,
			{ wrapper: mockAppRoot().build() },
		);

		expect(screen.getByRole('columnheader', { name: 'Nickname' })).toBeInTheDocument();
		expect(screen.getByRole('columnheader', { name: 'Organisation' })).toBeInTheDocument();
		expect(screen.getByText('ada@remote.tld')).toBeInTheDocument();
		expect(screen.getByText('Navy')).toBeInTheDocument();

		await userEvent.click(screen.getByRole('button', { name: 'Message_user' }));
		expect(onMessage).toHaveBeenCalledWith('ada@remote.tld');
	});

	it('R6: says so when the server found nobody', () => {
		render(<RemoteUsersTable results={{ service: 'remote.tld', columns: [], users: [] }} onMessage={jest.fn()} />, {
			wrapper: mockAppRoot().build(),
		});

		expect(screen.getByText('Remote_users_none_description')).toBeInTheDocument();
	});
});
