import { Field, FieldGroup, FieldLabel, FieldRow, TextInput } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { GenericModal } from '@rocket.chat/ui-client';
import { useToastMessageDispatch, useEndpoint } from '@rocket.chat/ui-contexts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ChangeEvent } from 'react';
import { useState, useId } from 'react';
import { useTranslation } from 'react-i18next';

export type RemoveContactModalProps = {
	_id: string;
	name: string;
	channelsCount: number;
	onClose: () => void;
};

const RemoveContactModal = ({ _id, name, channelsCount, onClose }: RemoveContactModalProps) => {
	const { t } = useTranslation();
	const [text, setText] = useState<string>('');

	const queryClient = useQueryClient();
	const removeContact = useEndpoint('POST', '/v1/omnichannel/contacts.delete');
	const dispatchToast = useToastMessageDispatch();
	const confirmationFieldId = useId();

	const confirmationText = t('Delete').toLowerCase();

	const removeContactMutation = useMutation({
		mutationFn: () => removeContact({ contactId: _id }),
		onSuccess: async () => {
			dispatchToast({ type: 'success', message: t('Contact_has_been_deleted') });
			await Promise.all([
				queryClient.invalidateQueries({
					queryKey: ['current-contacts'],
				}),
				queryClient.invalidateQueries({
					queryKey: ['getContactsByIds', _id],
				}),
			]);
			onClose();
		},
		onError: (error) => {
			dispatchToast({ type: 'error', message: error });
			onClose();
		},
	});

	const handleSubmit = useStableCallback((): void => {
		removeContactMutation.mutate();
	});

	return (
		<GenericModal
			onSubmit={handleSubmit}
			onCancel={onClose}
			confirmText={t('Delete')}
			title={t('Delete_Contact')}
			onClose={onClose}
			variant='danger'
			confirmDisabled={text !== confirmationText}
		>
			<FieldGroup>
				<Field>
					<FieldLabel htmlFor={confirmationFieldId}>
						{t('Are_you_sure_delete_contact', { contactName: name, channelsCount, confirmationText })}
					</FieldLabel>
					<FieldRow>
						<TextInput
							id={confirmationFieldId}
							value={text}
							name='confirmContactRemoval'
							onChange={(event: ChangeEvent<HTMLInputElement>) => setText(event.currentTarget.value)}
						/>
					</FieldRow>
				</Field>
			</FieldGroup>
		</GenericModal>
	);
};

export default RemoveContactModal;
