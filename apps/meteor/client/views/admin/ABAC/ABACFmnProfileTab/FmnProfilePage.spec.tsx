import { mockAppRoot } from '@rocket.chat/mock-providers';
import { QueryClient } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import FmnProfilePage from './FmnProfilePage';

type Status = { on: boolean; deviations: { id: string; detail: string }[] };

const renderPage = (getStatus: () => Promise<Status>, navigate = jest.fn()) => {
	render(<FmnProfilePage />, {
		wrapper: mockAppRoot()
			.withTranslations('en', 'core', {
				XMPP_FMN_Profile_Deviations_one: '{{count}} setting keeps the workspace from the profile',
				XMPP_FMN_Profile_Deviations_other: '{{count}} settings keep the workspace from the profile',
			})
			.withEndpoint('GET', '/v1/xmpp/fmn-profile', getStatus)
			.withRouter({ navigate })
			.withQueryClient(new QueryClient({ defaultOptions: { queries: { retry: false } } }))
			.build(),
	});
	return { navigate };
};

describe('FmnProfilePage', () => {
	it('says when the profile is off and leads to the XMPP server settings', async () => {
		const { navigate } = renderPage(async () => ({ on: false, deviations: [] }));

		expect(await screen.findByText('XMPP_FMN_Profile_Off')).toBeInTheDocument();
		await userEvent.click(screen.getByRole('button', { name: 'XMPP_FMN_Profile_Open_XMPP_Settings' }));

		expect(navigate).toHaveBeenCalledWith({ name: 'admin-settings', params: { group: 'Federation' } });
	});

	it('says when the workspace meets the profile', async () => {
		renderPage(async () => ({ on: true, deviations: [] }));

		expect(await screen.findByText('XMPP_FMN_Profile_Met')).toBeInTheDocument();
	});

	it('lists each deviation with its text, what to change and where', async () => {
		const { navigate } = renderPage(async () => ({
			on: true,
			deviations: [
				{ id: 'revocation', detail: 'No certificate revocation list and OCSP is off' },
				{ id: 'peer-clearance', detail: 'Allowed domains without a clearance receive nothing labelled: allied.example' },
			],
		}));

		const list = await screen.findByRole('list', { name: '2 settings keep the workspace from the profile' });
		const items = within(list).getAllByRole('listitem');
		expect(items).toHaveLength(2);

		expect(within(items[0]).getByText('XMPP_FMN_Profile_Deviation_Revocation')).toBeInTheDocument();
		expect(within(items[0]).getByText('No certificate revocation list and OCSP is off')).toBeInTheDocument();
		expect(within(items[0]).getByText('XMPP_FMN_Profile_Deviation_Revocation_Fix')).toBeInTheDocument();

		await userEvent.click(within(items[1]).getByRole('button', { name: 'XMPP_FMN_Profile_Open_Peer_Clearances' }));
		expect(navigate).toHaveBeenCalledWith({ name: 'admin-ABAC', params: { tab: 'peer-clearances' } });
	});

	it('shows a deviation it has no guide for by its id and text', async () => {
		renderPage(async () => ({ on: true, deviations: [{ id: 'user-search-off', detail: 'User search is off' }] }));

		expect(await screen.findByText('user-search-off')).toBeInTheDocument();
		expect(screen.getByText('User search is off')).toBeInTheDocument();
		expect(screen.queryByRole('button', { name: /XMPP_FMN_Profile_Open/ })).not.toBeInTheDocument();
	});

	it('offers a retry when the XMPP service cannot be asked', async () => {
		renderPage(jest.fn().mockRejectedValueOnce(new Error('unavailable')).mockResolvedValue({ on: true, deviations: [] }));

		expect(await screen.findByText('XMPP_FMN_Profile_Unavailable')).toBeInTheDocument();
		await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

		expect(await screen.findByText('XMPP_FMN_Profile_Met')).toBeInTheDocument();
	});
});
