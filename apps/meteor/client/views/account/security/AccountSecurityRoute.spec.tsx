import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import AccountSecurityRoute from './AccountSecurityRoute';

jest.mock('@rocket.chat/ui-e2ee/devices/MatrixDevices', () => ({ __esModule: true, default: () => 'Matrix devices' }));

const renderRoute = (joinEncryptedRooms: boolean) =>
	render(<AccountSecurityRoute />, {
		wrapper: mockAppRoot()
			.withJohnDoe()
			.withRouter({ getLocationHash: () => '#matrix-devices' })
			.withPermission('access-federation')
			.withSetting('Federation_Service_Enabled', true)
			.withSetting('Federation_Service_Join_Encrypted_Rooms', joinEncryptedRooms)
			.withSetting('E2E_Enable', false)
			.withSetting('Accounts_TwoFactorAuthentication_Enabled', false)
			.withSetting('Accounts_AllowPasswordChange', false)
			.build(),
	});

it('shows the Matrix devices when encrypted federated rooms are allowed, without native encryption', () => {
	renderRoute(true);
	expect(screen.getByText('Matrix devices')).toBeInTheDocument();
});

it('does not offer Matrix devices when encrypted federated rooms are not allowed', () => {
	renderRoute(false);
	expect(screen.queryByText('Matrix devices')).not.toBeInTheDocument();
});
