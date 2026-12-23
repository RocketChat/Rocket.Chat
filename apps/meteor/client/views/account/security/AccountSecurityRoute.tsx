import { usePermission, useSetting } from '@rocket.chat/ui-contexts';

import { useIsFederationEnabled } from '../../../hooks/useIsFederationEnabled';
import NotAuthorizedPage from '../../notAuthorized/NotAuthorizedPage';
import AccountSecurityPage from './AccountSecurityPage';

const AccountSecurityRoute = () => {
	const isTwoFactorEnabled = useSetting('Accounts_TwoFactorAuthentication_Enabled');
	const isE2EEnabled = useSetting('E2E_Enable');
	const allowPasswordChange = useSetting('Accounts_AllowPasswordChange');

	const federationEnabled = useIsFederationEnabled();
	const encryptedRoomsEnabled = useSetting('Federation_Service_Join_Encrypted_Rooms', false);
	const canAccessFederation = usePermission('access-federation');
	const matrixDevicesEnabled = federationEnabled && encryptedRoomsEnabled && canAccessFederation;
	const canViewSecurity = isTwoFactorEnabled || isE2EEnabled || allowPasswordChange || matrixDevicesEnabled;

	if (!canViewSecurity) {
		return <NotAuthorizedPage />;
	}

	return <AccountSecurityPage matrixDevicesEnabled={matrixDevicesEnabled} />;
};

export default AccountSecurityRoute;
