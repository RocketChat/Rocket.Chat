import type { IXmppFormField } from '@rocket.chat/core-typings';
import { ContextualbarClose, ContextualbarHeader, ContextualbarTitle } from '@rocket.chat/ui-client';
import { useEndpoint, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FormProvider, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import XmppFormEditor from './XmppFormEditor';
import type { XmppFormEditorValue } from './lib/formEditorValue';
import { toEditorValue, toFormDefinition } from './lib/formEditorValue';
import { xmppFormsQueryKeys } from '../../../lib/queryKeys';

export type XmppFormContextualBarProps = {
	/** The form being edited; a new one is published when absent */
	form?: {
		_id: string;
		slug: string;
		title: string;
		description?: string;
		rid: string;
		roomName?: string;
		node?: string;
		version: number;
		fields: IXmppFormField[];
	};
	onClose: () => void;
};

/**
 * Publishes a form, or changes one under a new version.
 */
const XmppFormContextualBar = ({ form, onClose }: XmppFormContextualBarProps) => {
	const { t } = useTranslation();
	const queryClient = useQueryClient();
	const dispatchToastMessage = useToastMessageDispatch();
	const saveForm = useEndpoint('POST', '/v1/xmpp/forms.save');

	const methods = useForm<XmppFormEditorValue>({ defaultValues: toEditorValue(form), mode: 'onChange' });

	const saveMutation = useMutation({
		mutationFn: (value: XmppFormEditorValue) => saveForm({ ...toFormDefinition(value), ...(form && { formId: form._id }) }),
		onSuccess: ({ form: saved }) => {
			dispatchToastMessage({ type: 'success', message: t('XMPP_Form_Saved_Toast', { title: saved.title }) });
			onClose();
		},
		onError: (error) => {
			dispatchToastMessage({ type: 'error', message: error });
		},
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: xmppFormsQueryKeys.all });
		},
	});

	return (
		<>
			<ContextualbarHeader>
				<ContextualbarTitle>{t(form ? 'XMPP_Form_Edit' : 'XMPP_Form_Add')}</ContextualbarTitle>
				<ContextualbarClose onClick={onClose} />
			</ContextualbarHeader>
			<FormProvider {...methods}>
				<XmppFormEditor
					published={form && { node: form.node, version: form.version, roomName: form.roomName }}
					isSaving={saveMutation.isPending}
					onSave={(value) => saveMutation.mutate(value)}
					onClose={onClose}
				/>
			</FormProvider>
		</>
	);
};

export default XmppFormContextualBar;
