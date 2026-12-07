import { Text } from '@rocket.chat/fuselage';
import { GenericMenu } from '@rocket.chat/ui-client';
import type { GenericMenuItemProps } from '@rocket.chat/ui-client';
import { useRouter, useSetModal } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import RetractXmppFormModal from './RetractXmppFormModal';

export type XmppFormMenuProps = {
	formId: string;
	title: string;
};

/**
 * The actions on one form: edit it, or retract it after a confirmation.
 */
const XmppFormMenu = ({ formId, title }: XmppFormMenuProps) => {
	const { t } = useTranslation();
	const router = useRouter();
	const setModal = useSetModal();

	const items: GenericMenuItemProps[] = [
		{
			id: 'edit',
			icon: 'edit',
			content: t('Edit'),
			onClick: () => router.navigate({ name: 'admin-xmpp-forms', params: { context: 'edit', id: formId } }),
		},
		{
			id: 'retract',
			icon: 'trash',
			iconColor: 'danger',
			content: <Text color='danger'>{t('XMPP_Form_Retract')}</Text>,
			onClick: () => setModal(<RetractXmppFormModal formId={formId} title={title} onClose={() => setModal(null)} />),
		},
	];

	return <GenericMenu title={t('XMPP_Form_Options', { title })} icon='kebab' sections={[{ items }]} />;
};

export default XmppFormMenu;
