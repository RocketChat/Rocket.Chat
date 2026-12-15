import { Field, FieldGroup, FieldHint, FieldLabel, FieldRow } from '@rocket.chat/fuselage-forms';
import { GenericModal, useEndpointMutation } from '@rocket.chat/ui-client';
import { useRouter, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import RoomAutoComplete from '../../../components/RoomAutoComplete';
import { xmppFormsQueryKeys } from '../../../lib/queryKeys';

export type ImportTestFormModalProps = {
	onClose: () => void;
};

/**
 * Publishes the SITREP test form, with its completed forms landing in the room the administrator picks.
 */
const ImportTestFormModal = ({ onClose }: ImportTestFormModalProps) => {
	const { t } = useTranslation();
	const router = useRouter();
	const queryClient = useQueryClient();
	const dispatchToastMessage = useToastMessageDispatch();
	const [rid, setRid] = useState('');

	const importMutation = useEndpointMutation('POST', '/v1/xmpp/forms.importTestForm', {
		onSuccess: ({ form }) => {
			dispatchToastMessage({ type: 'success', message: t('XMPP_Form_Saved_Toast', { title: form.title }) });
			void queryClient.invalidateQueries({ queryKey: xmppFormsQueryKeys.all });
			onClose();
			router.navigate({ name: 'admin-xmpp-forms', params: { context: 'edit', id: form._id } });
		},
	});

	return (
		<GenericModal
			variant='info'
			icon={null}
			title={t('XMPP_Forms_Import_Test_Form')}
			confirmText={t('Import')}
			confirmDisabled={!rid || importMutation.isPending}
			confirmLoading={importMutation.isPending}
			onConfirm={() => importMutation.mutate({ rid })}
			onCancel={onClose}
		>
			<FieldGroup>
				<Field>
					<FieldLabel required>{t('XMPP_Form_Room')}</FieldLabel>
					<FieldRow>
						<RoomAutoComplete scope='admin' value={rid} onChange={(value: unknown) => setRid(typeof value === 'string' ? value : '')} />
					</FieldRow>
					<FieldHint>{t('XMPP_Forms_Import_Test_Form_Hint')}</FieldHint>
				</Field>
			</FieldGroup>
		</GenericModal>
	);
};

export default ImportTestFormModal;
