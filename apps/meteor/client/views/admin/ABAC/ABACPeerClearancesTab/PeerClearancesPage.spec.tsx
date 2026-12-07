import { mockAppRoot } from '@rocket.chat/mock-providers';
import { QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import PeerClearancesPage from './PeerClearancesPage';

const peer = {
	_id: 'xmpp.allied.example',
	abacAttributes: [
		{ key: 'Classification', values: ['SECRET'] },
		{ key: 'Releasable', values: ['NATO', 'EU'] },
	],
	updatedBy: { _id: 'admin-id', username: 'admin' },
	_updatedAt: '2026-12-07T10:00:00.000Z',
};

const renderPage = (getPeers: jest.Mock, navigate = jest.fn()) => {
	render(<PeerClearancesPage />, {
		wrapper: mockAppRoot()
			.withTranslations('en', 'core', {
				ABAC_Xmpp_Peer_Clearance_Attribute: '{{key}}: {{values}}',
				ABAC_Xmpp_Peer_Clearance_Changed_By: 'by {{username}}',
			})
			.withEndpoint('GET', '/v1/abac/xmpp/peers', getPeers)
			.withRouter({ navigate })
			.withQueryClient(new QueryClient({ defaultOptions: { queries: { retry: false } } }))
			.build(),
	});
	return { navigate };
};

describe('PeerClearancesPage', () => {
	it('lists each server with what it is cleared for and who changed it last', async () => {
		renderPage(jest.fn(async () => ({ peers: [peer], count: 1, offset: 0, total: 1 })));

		expect(await screen.findByRole('cell', { name: 'xmpp.allied.example' })).toBeInTheDocument();
		expect(screen.getByText('Classification: SECRET')).toBeInTheDocument();
		expect(screen.getByText('Releasable: NATO,EU')).toBeInTheDocument();
		expect(screen.getByText('by admin')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'ABAC_Xmpp_Peer_Clearance_Options' })).toBeInTheDocument();
	});

	it('searches the domains as the administrator types', async () => {
		const getPeers = jest.fn(async (_params: unknown) => ({ peers: [], count: 0, offset: 0, total: 0 }));
		renderPage(getPeers);

		await userEvent.type(screen.getByRole('textbox', { name: 'ABAC_Xmpp_Peer_Search' }), 'allied');

		expect(await screen.findByText('No_results_found')).toBeInTheDocument();
		expect(getPeers).toHaveBeenLastCalledWith(expect.objectContaining({ filter: 'allied', offset: 0 }));
	});

	it('explains what a missing clearance means when no server holds one, and offers to add one', async () => {
		const { navigate } = renderPage(jest.fn(async () => ({ peers: [], count: 0, offset: 0, total: 0 })));

		expect(await screen.findByText('ABAC_Xmpp_Peer_Clearances_Empty')).toBeInTheDocument();
		expect(screen.getByText('ABAC_Xmpp_Peer_Clearances_Empty_Description')).toBeInTheDocument();

		await userEvent.click(screen.getAllByRole('button', { name: 'ABAC_Xmpp_Peer_Clearance_Add' })[0]);

		expect(navigate).toHaveBeenCalledWith({ name: 'admin-ABAC', params: { tab: 'peer-clearances', context: 'new' } });
	});

	it('offers a retry when the list cannot be read', async () => {
		const getPeers = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ peers: [peer], count: 1, offset: 0, total: 1 });
		renderPage(getPeers);

		await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));

		expect(await screen.findByRole('cell', { name: 'xmpp.allied.example' })).toBeInTheDocument();
	});
});
