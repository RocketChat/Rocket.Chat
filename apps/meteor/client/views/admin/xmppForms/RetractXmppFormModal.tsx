import { GenericModal, useEndpointMutation } from '@rocket.chat/ui-client';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useQueryClient } from '@tanstack/react-query';
import { Trans, useTranslation } from 'react-i18next';

import { xmppFormsQueryKeys } from '../../../lib/queryKeys';

export type RetractXmppFormModalProps = {
	formId: string;
	title: string;
	onClose: () => void;
};

/**
 * Asks before a form stops being offered: remote subscribers are told, and its completed forms stay in their room.
 */
const RetractXmppFormModal = ({ formId, title, onClose }: RetractXmppFormModalProps) => {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const dispatchToastMessage = useToastMessageDispatch();

	const retractMutation = useEndpointMutation('POST', '/v1/xmpp/forms.retract', {
		onSuccess: () => {
			dispatchToastMessage({ type: 'success', message: t('XMPP_Form_Retracted_Toast', { title }) });
		},
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: xmppFormsQueryKeys.all });
			onClose();
		},
	});

	return (
		<GenericModal
			variant='danger'
			icon={null}
			title={t('XMPP_Form_Retract')}
			confirmText={t('XMPP_Form_Retract')}
			confirmDisabled={retractMutation.isPending}
			onConfirm={() => retractMutation.mutate({ formId })}
			onCancel={onClose}
		>
			<Trans i18nKey='XMPP_Form_Retract_Content' values={{ title }} components={{ bold: <strong /> }} />
		</GenericModal>
	);
};

export default RetractXmppFormModal;
