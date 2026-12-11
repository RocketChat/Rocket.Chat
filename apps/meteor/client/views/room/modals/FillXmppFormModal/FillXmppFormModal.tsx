import { roomTakesSecurityLabels } from '@rocket.chat/core-typings';
import type { IRoom, IXmppFormField } from '@rocket.chat/core-typings';
import {
	Button,
	Modal,
	ModalClose,
	ModalContent,
	ModalFooter,
	ModalFooterControllers,
	ModalHeader,
	ModalTitle,
	Stack,
	Text,
} from '@rocket.chat/fuselage';
import { Field, FieldGroup, FieldLabel, FieldRow, Select } from '@rocket.chat/fuselage-forms';
import { useEndpoint, useSetting, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { FillXmppFormValue } from './XmppFormInputField';
import XmppFormInputField from './XmppFormInputField';
import { emptyInputValue, toSubmittedValues } from './submittedValues';
import {
	SecurityLabelFields,
	toSecurityLabel,
	toSecurityLabelFieldsValue,
	useSecurityLabelOptions,
} from '../../../../components/ABAC/SecurityLabels';

type FillableForm = { _id: string; title: string; description?: string; fields: IXmppFormField[] };

export type FillXmppFormModalProps = {
	room: Pick<IRoom, '_id' | 'securityLabels' | 'xmppFederation'>;
	/** The forms whose completed forms land in the room, the first one picked */
	forms: FillableForm[];
	onClose: () => void;
};

const emptyValues = (form: FillableForm | undefined) => (form?.fields ?? []).map(emptyInputValue);

/**
 * Fills in one of the room's forms and sends it to the room, under the label the user picks, as remote servers do.
 */
const FillXmppFormModal = ({ room, forms, onClose }: FillXmppFormModalProps) => {
	const { t } = useTranslation();
	const titleId = useId();
	const formElementId = useId();
	const dispatchToastMessage = useToastMessageDispatch();
	const submitForm = useEndpoint('POST', '/v1/xmpp/forms.submit');

	const labelsOffered = useSetting('ABAC_Security_Labels_Enabled', false) && roomTakesSecurityLabels(room);
	const { data: labelOptions } = useSecurityLabelOptions(room._id, 'sender', labelsOffered);
	const [label, setLabel] = useState(() => toSecurityLabelFieldsValue(undefined, undefined));

	const methods = useForm<FillXmppFormValue>({ defaultValues: { formId: forms[0]?._id ?? '', values: emptyValues(forms[0]) } });
	const formId = useWatch({ control: methods.control, name: 'formId' });
	const form = forms.find(({ _id }) => _id === formId);

	const submitMutation = useMutation({
		mutationFn: ({ values }: FillXmppFormValue) => {
			const securityLabel = labelsOffered ? toSecurityLabel(label, labelOptions) : undefined;
			return submitForm({ formId, values: toSubmittedValues(form?.fields ?? [], values), ...(securityLabel && { securityLabel }) });
		},
		onSuccess: () => {
			dispatchToastMessage({ type: 'success', message: t('XMPP_Form_Sent_Toast', { title: form?.title }) });
			onClose();
		},
		onError: (error) => {
			dispatchToastMessage({ type: 'error', message: error });
		},
	});

	const pickForm = (next: string) => methods.reset({ formId: next, values: emptyValues(forms.find(({ _id }) => _id === next)) });

	return (
		<FormProvider {...methods}>
			<Modal aria-labelledby={titleId} formId={formElementId} onSubmit={methods.handleSubmit((value) => submitMutation.mutate(value))}>
				<ModalHeader>
					<ModalTitle id={titleId}>{forms.length > 1 ? t('XMPP_Form_Fill_In') : (form?.title ?? t('XMPP_Form_Fill_In'))}</ModalTitle>
					<ModalClose aria-label={t('Close')} onClick={onClose} />
				</ModalHeader>
				<ModalContent>
					<Stack gap='x16'>
						{forms.length > 1 && (
							<Field>
								<FieldLabel>{t('XMPP_Form')}</FieldLabel>
								<FieldRow>
									<Select
										options={forms.map(({ _id, title }): [string, string] => [_id, title])}
										value={formId}
										onChange={(value) => pickForm(String(value))}
									/>
								</FieldRow>
							</Field>
						)}
						{form?.description && (
							<Text is='p' fontScale='p2' color='default'>
								{form.description}
							</Text>
						)}
						<FieldGroup key={formId}>
							{form?.fields.map((field, index) => (
								<XmppFormInputField key={field.var} field={field} index={index} />
							))}
						</FieldGroup>
						{labelsOffered && labelOptions && (
							<SecurityLabelFields
								options={labelOptions}
								value={label}
								onChange={setLabel}
								noClassificationText={t('XMPP_Form_Label_Room_Default')}
							/>
						)}
					</Stack>
				</ModalContent>
				<ModalFooter>
					<ModalFooterControllers>
						<Button variant='secondary' onClick={onClose}>
							{t('Cancel')}
						</Button>
						<Button variant='primary' type='submit' disabled={!form} loading={submitMutation.isPending}>
							{t('Send')}
						</Button>
					</ModalFooterControllers>
				</ModalFooter>
			</Modal>
		</FormProvider>
	);
};

export default FillXmppFormModal;
