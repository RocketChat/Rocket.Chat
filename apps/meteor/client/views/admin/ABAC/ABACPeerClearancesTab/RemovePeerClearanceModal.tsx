import { GenericModal, useEndpointMutation } from '@rocket.chat/ui-client';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useQueryClient } from '@tanstack/react-query';
import { Trans, useTranslation } from 'react-i18next';

import { ABACQueryKeys } from '../../../../lib/queryKeys';

export type RemovePeerClearanceModalProps = {
	domain: string;
	onClose: () => void;
};

/**
 * Asks before a remote server is cleared for nothing again.
 */
const RemovePeerClearanceModal = ({ domain, onClose }: RemovePeerClearanceModalProps) => {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const dispatchToastMessage = useToastMessageDispatch();

	const removeMutation = useEndpointMutation('DELETE', '/v1/abac/xmpp/peers/:domain/clearance', {
		keys: { domain },
		onSuccess: () => {
			dispatchToastMessage({ type: 'success', message: t('ABAC_Xmpp_Peer_Clearance_Removed_Toast', { domain }) });
		},
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: ABACQueryKeys.xmppPeers.all() });
			onClose();
		},
	});

	return (
		<GenericModal
			variant='danger'
			icon={null}
			title={t('ABAC_Xmpp_Peer_Clearance_Remove')}
			confirmText={t('Remove')}
			confirmDisabled={removeMutation.isPending}
			onConfirm={() => removeMutation.mutate()}
			onCancel={onClose}
		>
			<Trans i18nKey='ABAC_Xmpp_Peer_Clearance_Remove_Content' values={{ domain }} components={{ bold: <strong /> }} />
		</GenericModal>
	);
};

export default RemovePeerClearanceModal;
