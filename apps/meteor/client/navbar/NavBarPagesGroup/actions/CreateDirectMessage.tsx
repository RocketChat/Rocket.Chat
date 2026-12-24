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
import { useEndpoint, useToastMessageDispatch, useSetting } from '@rocket.chat/ui-contexts';
import { useMutation } from '@tanstack/react-query';
import { useId, memo } from 'react';
import { useForm, Controller, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import UserAutoCompleteMultiple from '../../../components/UserAutoCompleteMultiple';
import { useGoToRoom } from '../../../views/room/hooks/useGoToRoom';

export type CreateDirectMessageProps = { onClose: () => void; onSuccess?: (rid: string) => void | Promise<void> };

const CreateDirectMessage = ({ onClose, onSuccess }: CreateDirectMessageProps) => {
	const { t } = useTranslation();
	const directMaxUsers = useSetting('DirectMesssage_maxUsers', 1);
	const xmppEnabled = useSetting('XMPP_Server_Enabled', false);
	const createDMFormId = useId();
	const dispatchToastMessage = useToastMessageDispatch();

	const createDirectAction = useEndpoint('POST', '/v1/dm.create');

	const { control, handleSubmit } = useForm<{ users: string[] }>({ defaultValues: { users: [] } });
	const users = useWatch({ control, name: 'users' });
	const federation = useSetting('Federation_Service_Enabled', false);
	const encryption = useSetting('Federation_Service_Join_Encrypted_Rooms', false);
	const matrix = federation && users.some((member) => /^@[^:\s]+:\S+$/.test(member));
	const hint = () => {
		if (matrix && users.length > 1) return ` · ${t('Federation_Matrix_Group_dm_hint')}`;
		if (matrix && encryption) return ` · ${t('Federation_Matrix_New_dm_hint')}`;
	};
	const { isSubmitting, isValidating, errors } = useFormState({ control });

	const goToRoom = useGoToRoom();

	const mutateDirectMessage = useMutation({
		mutationFn: createDirectAction,
		onSuccess: ({ room }) => {
			goToRoom(room.rid);
			void onSuccess?.(room.rid);
		},
		onError: (error) => {
			dispatchToastMessage({ type: 'error', message: error });
		},
		onSettled: () => {
			onClose();
		},
	});

	const handleCreate = async ({ users }: { users: IUser['username'][] }) => {
		return mutateDirectMessage.mutateAsync({ usernames: users.join(',') });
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
								render={({ field }) => (
									<UserAutoCompleteMultiple
										{...field}
										blurOnSelect
										federated={federation}
										xmpp={xmppEnabled}
										aria-required='true'
										error={errors.users?.message}
									/>
								)}
							/>
						</FieldRow>
						{errors.users && <FieldError>{errors.users.message}</FieldError>}
						<FieldHint aria-live='polite'>
							{t('Direct_message_creation_description_hint')}
							{hint()}
						</FieldHint>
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
