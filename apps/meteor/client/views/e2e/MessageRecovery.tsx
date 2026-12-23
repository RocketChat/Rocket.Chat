import { useLayout, usePermission, useRouter, useSetting, useUserId } from '@rocket.chat/ui-contexts';

import { useIsFederationEnabled } from '../../hooks/useIsFederationEnabled';
import { useStoredItem } from '../../hooks/useStoredItem';
import { STORAGE_KEYS } from '../../lib/sdk/storage';
import RecoverySession from './RecoverySession';

const MessageRecovery = () => {
	const user = useUserId();
	const loggedIn = useStoredItem(STORAGE_KEYS.LOGIN_TOKEN);
	const native = useSetting('E2E_Enable', false);
	const federation = useIsFederationEnabled();
	const encrypted = useSetting('Federation_Service_Join_Encrypted_Rooms', false);
	const permitted = usePermission('access-federation');
	const device = useStoredItem(STORAGE_KEYS.MATRIX_DEVICE);
	const matrix = federation && encrypted && permitted;
	const router = useRouter();
	const embeddedAdmin = useLayout().isEmbedded && router.getLocationPathname().startsWith('/admin');
	if (!user || !loggedIn || embeddedAdmin || (!native && !matrix)) return null;

	// Never carry an open credential dialog across a login or a change of access.
	return <RecoverySession key={`${user}:${native}:${matrix && device}`} native={native} matrix={matrix} device={device} />;
};

export default MessageRecovery;
