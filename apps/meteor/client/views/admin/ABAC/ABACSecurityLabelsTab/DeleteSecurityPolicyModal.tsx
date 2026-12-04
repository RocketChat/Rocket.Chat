import { Text } from '@rocket.chat/fuselage';
import { GenericModal } from '@rocket.chat/ui-client';
import { useEndpoint, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { ABACQueryKeys } from '../../../../lib/queryKeys';

export type DeleteSecurityPolicyModalProps = {
	onClose: () => void;
};

/**
 * Removes the active security policy once the administrator confirms, which stops members from labelling messages.
 */
const DeleteSecurityPolicyModal = ({ onClose }: DeleteSecurityPolicyModalProps) => {
	const { t } = useTranslation();
	const deleteSecurityPolicy = useEndpoint('DELETE', '/v1/abac/security-policy');
	const dispatchToastMessage = useToastMessageDispatch();
	const queryClient = useQueryClient();

	const remove = useMutation({
		mutationFn: async () => deleteSecurityPolicy(),
		onSuccess: () => {
			dispatchToastMessage({ type: 'success', message: t('ABAC_Security_Policy_Deleted_Successfully') });
			onClose();
		},
		onError: (error) => dispatchToastMessage({ type: 'error', message: error }),
		onSettled: () => queryClient.invalidateQueries({ queryKey: ABACQueryKeys.all }),
	});

	return (
		<GenericModal
			variant='danger'
			icon={null}
			title={t('ABAC_Security_Policy_Delete_Title')}
			confirmText={t('ABAC_Security_Policy_Delete_Title')}
			confirmLoading={remove.isPending}
			onConfirm={() => remove.mutate()}
			onCancel={onClose}
			onClose={onClose}
		>
			<Text is='p' fontScale='p2'>
				{t('ABAC_Security_Policy_Delete_Confirmation')}
			</Text>
		</GenericModal>
	);
};

export default DeleteSecurityPolicyModal;
