import { mockAppRoot } from '@rocket.chat/mock-providers';
import { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import PeerClearanceContextualBar from './PeerClearanceContextualBar';

const mockDispatchToastMessage = jest.fn();

jest.mock('@rocket.chat/ui-contexts', () => ({
	...jest.requireActual('@rocket.chat/ui-contexts'),
	useToastMessageDispatch: () => mockDispatchToastMessage,
}));

jest.mock('../hooks/useAttributeList', () => ({
	useAttributeList: jest.fn(() => ({
		data: {
			attributes: [
				{ value: 'Classification', label: 'Classification', attributeValues: ['RESTRICTED', 'SECRET'] },
				{ value: 'Releasable', label: 'Releasable', attributeValues: ['NATO', 'EU'] },
			],
		},
		isLoading: false,
	})),
}));

const renderBar = (props: Partial<Parameters<typeof PeerClearanceContextualBar>[0]> = {}) => {
	const save = jest.fn(async (_body: unknown) => ({
		peer: { _id: 'xmpp.allied.example', abacAttributes: [], updatedBy: { _id: 'admin-id' }, _updatedAt: '2026-12-07T00:00:00.000Z' },
	}));
	const onClose = jest.fn();

	render(<PeerClearanceContextualBar onClose={onClose} {...props} />, {
		wrapper: mockAppRoot()
			.withTranslations('en', 'core', { ABAC_Xmpp_Peer_Clearance_Saved: 'Clearance saved for {{domain}}' })
			.withSetting('ABAC_Attribute_Store', 'local')
			.withEndpoint('PUT', '/v1/abac/xmpp/peers/:domain/clearance', save)
			.withQueryClient(new QueryClient({ defaultOptions: { queries: { retry: false } } }))
			.build(),
	});

	return { save, onClose };
};

const saveButton = () => screen.getByRole('button', { name: 'Save' });

describe('PeerClearanceContextualBar', () => {
	beforeEach(() => jest.clearAllMocks());

	it('names the domain field and keeps Save disabled until the form is complete', async () => {
		renderBar();

		expect(screen.getByText('ABAC_Xmpp_Peer_Clearance_Add')).toBeInTheDocument();
		expect(screen.getByRole('textbox', { name: /ABAC_Xmpp_Peer_Domain/ })).toHaveAttribute('aria-required', 'true');
		expect(saveButton()).toBeDisabled();
	});

	it('refuses an address that is not a bare domain', async () => {
		renderBar();

		await userEvent.type(screen.getByRole('textbox', { name: /ABAC_Xmpp_Peer_Domain/ }), 'user@xmpp.allied.example');

		expect(await screen.findByRole('alert')).toHaveTextContent('ABAC_Xmpp_Peer_Domain_Invalid');
	});

	it('keeps the domain of an existing clearance and waits for a change before saving', () => {
		renderBar({ peer: { domain: 'xmpp.allied.example', attributes: [{ key: 'Classification', values: ['SECRET'] }] } });

		expect(screen.getByText('ABAC_Xmpp_Peer_Clearance_Edit')).toBeInTheDocument();
		expect(screen.getByRole('textbox', { name: /ABAC_Xmpp_Peer_Domain/ })).toHaveAttribute('readonly');
		expect(screen.getByRole('textbox', { name: /ABAC_Xmpp_Peer_Domain/ })).toHaveValue('xmpp.allied.example');
		expect(saveButton()).toBeDisabled();
	});

	it('sends the clearance as a map of attributes and closes', async () => {
		const { save, onClose } = renderBar({
			peer: {
				domain: 'xmpp.allied.example',
				attributes: [
					{ key: 'Classification', values: ['SECRET'] },
					{ key: 'Releasable', values: ['NATO'] },
				],
			},
		});

		await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
		await waitFor(() => expect(saveButton()).toBeEnabled());
		await userEvent.click(saveButton());

		await waitFor(() => expect(save).toHaveBeenCalledWith({ attributes: { Classification: ['SECRET'] } }));
		expect(mockDispatchToastMessage).toHaveBeenCalledWith({ type: 'success', message: 'Clearance saved for xmpp.allied.example' });
		expect(onClose).toHaveBeenCalled();
	});
});
