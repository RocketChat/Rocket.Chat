import { useHasLicenseModule } from '@rocket.chat/ui-client';
import { MessageFooterCallout } from '@rocket.chat/ui-composer';
import { useTranslation } from 'react-i18next';

import ComposerSkeleton from './ComposerSkeleton';

/** Says why an XMPP room is read-only (configuration-and-lifecycle R16). */
const ComposerXMPPOff = () => {
	const { t } = useTranslation();
	// A missing license also reads the setting as off, so the license is the reason to give first
	const { data: licensed, isLoading } = useHasLicenseModule('xmpp-federation');

	if (isLoading) {
		return <ComposerSkeleton />;
	}

	return (
		<MessageFooterCallout>{t(licensed === false ? 'XMPP_Room_read_only_license' : 'XMPP_Room_read_only_disabled')}</MessageFooterCallout>
	);
};

export default ComposerXMPPOff;
