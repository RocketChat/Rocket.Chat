import type { IUser } from '@rocket.chat/core-typings';
import {
	Modal,
	Button,
	ModalHeader,
	ModalTitle,
	ModalClose,
	ModalContent,
	ModalFooter,
	ModalFooterControllers,
} from '@rocket.chat/fuselage';
import { FieldGroup, Field, FieldLabel, FieldRow, FieldError, FieldHint } from '@rocket.chat/fuselage-forms';
import { useEndpoint, useSetting } from '@rocket.chat/ui-contexts';
import { useMutation } from '@tanstack/react-query';
import { useId, memo } from 'react';
import { useForm, Controller, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import UserAutoCompleteMultiple from '../../../components/UserAutoCompleteMultiple';
import { getErrorMessage } from '../../../lib/errorHandling';
import { useGoToRoom } from '../../../views/room/hooks/useGoToRoom';

export type CreateDirectMessageProps = { onClose: () => void; onSuccess?: (rid: string) => void | Promise<void> };

const CreateDirectMessage = ({ onClose, onSuccess }: CreateDirectMessageProps) => {
	const { t } = useTranslation();
	const directMaxUsers = useSetting('DirectMesssage_maxUsers', 1);
	const xmppEnabled = useSetting('XMPP_Server_Enabled', false);
	const createDMFormId = useId();

	const createDirectAction = useEndpoint('POST', '/v1/dm.create');

	const { control, handleSubmit, setError } = useForm({ defaultValues: { users: [] } });
	const { isSubmitting, isValidating, errors } = useFormState({ control });

	const goToRoom = useGoToRoom();

	const mutateDirectMessage = useMutation({
		mutationFn: createDirectAction,
		onSuccess: ({ room }) => {
			goToRoom(room.rid);
			void onSuccess?.(room.rid);
			onClose();
		},
	});

	// A refused direct message keeps the dialog and the picked users, so the user can fix the recipients and try again.
	const handleCreate = async ({ users }: { users: IUser['username'][] }) => {
		try {
			await mutateDirectMessage.mutateAsync({ usernames: users.join(',') });
		} catch (error) {
			setError('users', { type: 'server', message: getErrorMessage(error, 'Something_went_wrong') });
		}
	};

	return (
		<Modal aria-labelledby={`${createDMFormId}-title`} onSubmit={handleSubmit(handleCreate)}>
			<ModalHeader>
				<ModalTitle id={`${createDMFormId}-title`}>{t('Create_direct_message')}</ModalTitle>
				<ModalClose tabIndex={-1} onClick={onClose} />
			</ModalHeader>
			<ModalContent>
				<FieldGroup>
					<Field>
						<FieldLabel>{t('Direct_message_creation_description')}</FieldLabel>
						<FieldRow>
							<Controller
								name='users'
								rules={{
									required: t('Direct_message_creation_error'),
									validate: (users) =>
										users.length + 1 > directMaxUsers
											? t('error-direct-message-max-user-exceeded', { maxUsers: directMaxUsers })
											: undefined,
								}}
								control={control}
								render={({ field: { name, onChange, value, onBlur } }) => (
									<UserAutoCompleteMultiple
										name={name}
										onChange={onChange}
										value={value}
										onBlur={onBlur}
										federated
										xmpp={xmppEnabled}
										aria-required='true'
										error={errors.users?.message}
									/>
								)}
							/>
						</FieldRow>
						{errors.users && <FieldError>{errors.users.message}</FieldError>}
						<FieldHint>{t('Direct_message_creation_description_hint')}</FieldHint>
					</Field>
				</FieldGroup>
			</ModalContent>
			<ModalFooter>
				<ModalFooterControllers>
					<Button onClick={onClose}>{t('Cancel')}</Button>
					<Button loading={isSubmitting || isValidating} type='submit' variant='primary'>
						{t('Create')}
					</Button>
				</ModalFooterControllers>
			</ModalFooter>
		</Modal>
	);
};

export default memo(CreateDirectMessage);
