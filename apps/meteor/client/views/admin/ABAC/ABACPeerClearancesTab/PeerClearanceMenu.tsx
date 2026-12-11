import { GenericMenu } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import { usePeerClearanceItems } from '../hooks/usePeerClearanceItems';

export type PeerClearanceMenuProps = {
	domain: string;
};

const PeerClearanceMenu = ({ domain }: PeerClearanceMenuProps) => {
	const { t } = useTranslation();
	const items = usePeerClearanceItems(domain);

	return <GenericMenu title={t('ABAC_Xmpp_Peer_Clearance_Options', { domain })} icon='kebab' sections={[{ items }]} />;
};

export default PeerClearanceMenu;
