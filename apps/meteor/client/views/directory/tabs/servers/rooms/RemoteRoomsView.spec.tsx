import { mockAppRoot } from '@rocket.chat/mock-providers';
import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import RemoteRoomsView from './RemoteRoomsView';

const renderView = ({ join = jest.fn(), browse = jest.fn() }: { join?: jest.Mock; browse?: jest.Mock }) => {
	const navigate = jest.fn();
	const dispatchToast = jest.fn();
	render(<RemoteRoomsView />, {
		wrapper: mockAppRoot()
			.withEndpoint('POST', '/v1/xmpp/rooms.join', join)
			.withEndpoint('GET', '/v1/xmpp/rooms.browse', browse)
			.withRouter({ navigate })
			.withToastMessageDispatch(dispatchToast)
			.withQueryClient(new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }))
			.build(),
	});
	return { navigate, dispatchToast };
};

describe('RemoteRoomsView (fmn-spiral-6 remote-rooms R8)', () => {
	it('R1, R2: joins a room by the address typed and opens its local room', async () => {
		const join = jest.fn(async () => ({ rid: 'mirror', name: 'ops-remote', alreadyMember: false }));
		const { navigate, dispatchToast } = renderView({ join });

		await userEvent.type(screen.getByRole('textbox', { name: 'Remote_room_address' }), 'ops@conference.remote.tld{Enter}');

		expect(join).toHaveBeenCalledWith({ roomJid: 'ops@conference.remote.tld' });
		await waitFor(() => expect(navigate).toHaveBeenCalledWith({ name: 'group', params: { name: 'ops-remote' } }));
		expect(dispatchToast).toHaveBeenCalledWith({ type: 'success', message: 'Remote_room_joined' });
	});

	it('R3: tells why a join was refused in a toast', async () => {
		const refusal = { error: 'error-xmpp-remote-refused-registration-required' };
		const join = jest.fn(async () => {
			throw refusal;
		});
		const { navigate, dispatchToast } = renderView({ join });

		await userEvent.type(screen.getByRole('textbox', { name: 'Remote_room_address' }), 'ops@conference.remote.tld{Enter}');

		await waitFor(() => expect(dispatchToast).toHaveBeenCalledWith({ type: 'error', message: refusal }));
		expect(navigate).not.toHaveBeenCalled();
	});

	it('R10: asks for the password when the room wants one, keeps asking while it is refused, then opens the room', async () => {
		const join = jest
			.fn()
			.mockRejectedValueOnce({ error: 'error-xmpp-remote-password-required' })
			.mockRejectedValueOnce({ error: 'error-xmpp-remote-wrong-password' })
			.mockResolvedValueOnce({ rid: 'mirror', name: 'ops-remote', alreadyMember: false });
		const { navigate, dispatchToast } = renderView({ join });

		await userEvent.type(screen.getByRole('textbox', { name: 'Remote_room_address' }), 'ops@conference.remote.tld{Enter}');
		const password = await screen.findByLabelText('Password');

		await userEvent.type(password, 'nope{Enter}');
		expect(await screen.findByText('error-xmpp-remote-wrong-password')).toBeInTheDocument();
		expect(join).toHaveBeenLastCalledWith({ roomJid: 'ops@conference.remote.tld', password: 'nope' });

		await userEvent.clear(password);
		await userEvent.type(password, '1234{Enter}');

		await waitFor(() => expect(navigate).toHaveBeenCalledWith({ name: 'group', params: { name: 'ops-remote' } }));
		expect(join).toHaveBeenLastCalledWith({ roomJid: 'ops@conference.remote.tld', password: '1234' });
		expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
		expect(dispatchToast).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
	});

	it('R5, R10: asks for the password of a listed password-protected room before joining it', async () => {
		const join = jest.fn(async () => ({ rid: 'mirror', name: 'vault-remote', alreadyMember: false }));
		const browse = jest.fn(async () => ({
			service: 'conference.remote.tld',
			rooms: [{ jid: 'vault@conference.remote.tld', name: 'Vault', passwordProtected: true }],
			truncated: false,
		}));
		renderView({ join, browse });

		await userEvent.type(screen.getByRole('textbox', { name: 'Remote_server' }), 'remote.tld{Enter}');
		await userEvent.click(await screen.findByRole('button', { name: 'Join_room_name' }));

		expect(join).not.toHaveBeenCalled();
		await userEvent.type(await screen.findByLabelText('Password'), '1234{Enter}');
		await waitFor(() => expect(join).toHaveBeenCalledWith({ roomJid: 'vault@conference.remote.tld', password: '1234' }));
	});

	it('R4: lists the rooms of the server typed, and asks for the next page', async () => {
		const browse = jest
			.fn()
			.mockResolvedValueOnce({
				service: 'conference.remote.tld',
				rooms: [{ jid: 'a@conference.remote.tld', name: 'Alpha' }],
				next: 'p2',
				truncated: false,
			})
			.mockResolvedValueOnce({
				service: 'conference.remote.tld',
				rooms: [{ jid: 'b@conference.remote.tld', name: 'Bravo' }],
				truncated: false,
			});
		renderView({ browse });

		await userEvent.type(screen.getByRole('textbox', { name: 'Remote_server' }), 'remote.tld{Enter}');

		expect(await screen.findByText('Alpha')).toBeInTheDocument();
		expect(browse).toHaveBeenCalledWith({ service: 'remote.tld' });

		await userEvent.click(screen.getByRole('button', { name: 'Load_more' }));

		expect(await screen.findByText('Bravo')).toBeInTheDocument();
		expect(browse).toHaveBeenLastCalledWith({ service: 'remote.tld', after: 'p2' });
	});

	it('R4: asks the server again when the same server is browsed again', async () => {
		const browse = jest
			.fn()
			.mockResolvedValueOnce({ service: 'conference.remote.tld', rooms: [], truncated: false })
			.mockResolvedValueOnce({
				service: 'conference.remote.tld',
				rooms: [{ jid: 'new@conference.remote.tld', name: 'Newly created' }],
				truncated: false,
			});
		renderView({ browse });

		const server = screen.getByRole('textbox', { name: 'Remote_server' });
		await userEvent.type(server, 'remote.tld{Enter}');
		await waitFor(() => expect(browse).toHaveBeenCalledTimes(1));

		await userEvent.type(server, '{Enter}');

		expect(await screen.findByText('Newly created')).toBeInTheDocument();
		expect(browse).toHaveBeenCalledTimes(2);
		expect(browse).toHaveBeenLastCalledWith({ service: 'remote.tld' });
	});
});
