import { useRouteParameter, useRouter } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { useABACTabPermissions } from './hooks/useABACTabPermissions';
import { useAreAttributesManagedElsewhere } from './hooks/useAreAttributesManagedElsewhere';
import { PageTabs } from '../../../components/PageTabs';

const AdminABACTabs = () => {
	const { t } = useTranslation();
	const router = useRouter();
	const tab = useRouteParameter('tab');
	const tabPermissions = useABACTabPermissions();
	const isExternalStore = useAreAttributesManagedElsewhere();

	return (
		<PageTabs
			items={[
				{ id: 'settings', label: t('Settings'), hidden: !tabPermissions.settings },
				{ id: 'room-attributes', label: t('ABAC_Room_Attributes'), hidden: !tabPermissions['room-attributes'] || isExternalStore },
				{ id: 'rooms', label: t('Rooms'), hidden: !tabPermissions.rooms },
				{ id: 'security-labels', label: t('ABAC_Security_Labels'), hidden: !tabPermissions['security-labels'] },
				{ id: 'peer-clearances', label: t('ABAC_Xmpp_Peer_Clearances'), hidden: !tabPermissions['peer-clearances'] },
				{ id: 'fmn-profile', label: t('XMPP_FMN_Profile'), hidden: !tabPermissions['fmn-profile'] },
				{ id: 'logs', label: t('ABAC_Logs'), hidden: !tabPermissions.logs },
			]}
			selected={tab}
			onSelect={(tab) => router.navigate({ name: 'admin-ABAC', params: { tab } })}
		/>
	);
};

export default AdminABACTabs;
