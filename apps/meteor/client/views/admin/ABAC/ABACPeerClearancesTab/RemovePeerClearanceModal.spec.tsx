import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import RemovePeerClearanceModal from './RemovePeerClearanceModal';

const mockDispatchToastMessage = jest.fn();

jest.mock('@rocket.chat/ui-contexts', () => ({
	...jest.requireActual('@rocket.chat/ui-contexts'),
	useToastMessageDispatch: () => mockDispatchToastMessage,
}));

const appRoot = mockAppRoot().withTranslations('en', 'core', {
	Remove: 'Remove',
	Cancel: 'Cancel',
	ABAC_Xmpp_Peer_Clearance_Remove: 'Remove server clearance',
	ABAC_Xmpp_Peer_Clearance_Remove_Content: '<bold>{{domain}}</bold> will be cleared for nothing.',
	ABAC_Xmpp_Peer_Clearance_Removed_Toast: 'Clearance removed for {{domain}}',
});

describe('RemovePeerClearanceModal', () => {
	beforeEach(() => jest.clearAllMocks());

	it('names the server it is about to clear for nothing', () => {
		render(<RemovePeerClearanceModal domain='xmpp.allied.example' onClose={jest.fn()} />, { wrapper: appRoot.build() });

		expect(screen.getByRole('dialog', { name: 'Remove server clearance' })).toBeInTheDocument();
		expect(screen.getByText('xmpp.allied.example')).toBeInTheDocument();
	});

	it('removes the clearance once confirmed, and says so', async () => {
		const remove = jest.fn().mockResolvedValue(null);
		const onClose = jest.fn();
		render(<RemovePeerClearanceModal domain='xmpp.allied.example' onClose={onClose} />, {
			wrapper: appRoot.withEndpoint('DELETE', '/v1/abac/xmpp/peers/:domain/clearance', remove).build(),
		});

		await userEvent.click(screen.getByRole('button', { name: 'Remove' }));

		await waitFor(() => expect(remove).toHaveBeenCalled());
		expect(mockDispatchToastMessage).toHaveBeenCalledWith({ type: 'success', message: 'Clearance removed for xmpp.allied.example' });
		expect(onClose).toHaveBeenCalled();
	});

	it('removes nothing when cancelled', async () => {
		const remove = jest.fn();
		const onClose = jest.fn();
		render(<RemovePeerClearanceModal domain='xmpp.allied.example' onClose={onClose} />, {
			wrapper: appRoot.withEndpoint('DELETE', '/v1/abac/xmpp/peers/:domain/clearance', remove).build(),
		});

		await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

		expect(onClose).toHaveBeenCalled();
		expect(remove).not.toHaveBeenCalled();
	});
});
