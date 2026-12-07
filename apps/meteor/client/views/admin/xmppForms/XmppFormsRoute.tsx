import { PageSkeleton, useHasLicenseModule } from '@rocket.chat/ui-client';
import { usePermission } from '@rocket.chat/ui-contexts';

import XmppFormsPage from './XmppFormsPage';
import NotAuthorizedPage from '../../notAuthorized/NotAuthorizedPage';

/**
 * The forms this workspace offers over XMPP, for those who manage them under the federation licence.
 */
const XmppFormsRoute = () => {
	const canManage = usePermission('manage-xmpp-forms');
	const { data: hasFederation = false, isPending } = useHasLicenseModule('federation');

	if (isPending) {
		return <PageSkeleton />;
	}

	if (!canManage || !hasFederation) {
		return <NotAuthorizedPage />;
	}

	return <XmppFormsPage />;
};

export default XmppFormsRoute;
