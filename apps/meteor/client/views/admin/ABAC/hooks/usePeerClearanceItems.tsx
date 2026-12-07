import { Text } from '@rocket.chat/fuselage';
import type { GenericMenuItemProps } from '@rocket.chat/ui-client';
import { useRouter, useSetModal } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import RemovePeerClearanceModal from '../ABACPeerClearancesTab/RemovePeerClearanceModal';

/**
 * The actions on one remote server's clearance: edit it, or remove it after a confirmation.
 */
export const usePeerClearanceItems = (domain: string): GenericMenuItemProps[] => {
	const { t } = useTranslation();
	const router = useRouter();
	const setModal = useSetModal();

	return [
		{
			id: 'edit',
			icon: 'edit',
			content: t('Edit'),
			onClick: () => router.navigate({ name: 'admin-ABAC', params: { tab: 'peer-clearances', context: 'edit', id: domain } }),
		},
		{
			id: 'remove',
			icon: 'trash',
			iconColor: 'danger',
			content: <Text color='danger'>{t('Remove')}</Text>,
			onClick: () => setModal(<RemovePeerClearanceModal domain={domain} onClose={() => setModal(null)} />),
		},
	];
};
