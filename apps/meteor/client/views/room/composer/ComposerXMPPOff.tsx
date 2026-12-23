import { useHasLicenseModule } from '@rocket.chat/ui-client';
import { MessageFooterCallout } from '@rocket.chat/ui-composer';
import { useTranslation } from 'react-i18next';

/** Says why an XMPP room is read-only (configuration-and-lifecycle R16). */
const ComposerXMPPOff = () => {
	const { t } = useTranslation();
	// A missing license also reads the setting as off, so the license is the reason to give first
	const { data: licensed } = useHasLicenseModule('xmpp-federation');

	return (
		<MessageFooterCallout>{t(licensed === false ? 'XMPP_Room_read_only_license' : 'XMPP_Room_read_only_disabled')}</MessageFooterCallout>
	);
};

export default ComposerXMPPOff;
