import type { IAbacAttributeDefinition, IRoom } from '@rocket.chat/core-typings';
import { Box, Modal, Icon, Callout, ModalHeader, ModalTitle, ModalClose } from '@rocket.chat/fuselage';
import { TextInput, Field, ToggleSwitch, FieldGroup, FieldLabel, FieldRow, FieldError, FieldHint } from '@rocket.chat/fuselage-forms';
import { useHasLicenseModule } from '@rocket.chat/ui-client';
import type { TranslationKey } from '@rocket.chat/ui-contexts';
import {
	useSetting,
	useTranslation,
	useEndpoint,
	useToastMessageDispatch,
	usePermissionWithScopedRoles,
	usePermission,
} from '@rocket.chat/ui-contexts';
import type { ComponentProps } from 'react';
import { useId, useEffect, useMemo } from 'react';
import { useForm, Controller, FormProvider, useWatch, useFormState } from 'react-hook-form';

import type { AbacRoomCreation } from '../../../components/ABAC/AbacRoomCreation';
import {
	AbacManagedField,
	CreateRoomSteps,
	getInitialAbacAttributes,
	isAbacCreationBlocked,
	useAbacCreationFlow,
} from '../../../components/ABAC/AbacRoomCreation';
import UserAutoCompleteMultiple from '../../../components/UserAutoCompleteMultiple';
import { useCreateChannelTypePermission } from '../../../hooks/useCreateChannelTypePermission';
import { useIsFederationEnabled } from '../../../hooks/useIsFederationEnabled';
import { useGoToRoom } from '../../../views/room/hooks/useGoToRoom';
import { useEncryptedRoomDescription } from './useEncryptedRoomDescription';

export type CreateChannelModalProps = {
	teamId?: string;
	mainRoom?: IRoom;
	onClose: () => void;
	reload?: () => void;
	onSuccess?: (rid: string) => void | Promise<void>;
	abac?: AbacRoomCreation;
};

type CreateChannelModalPayload = {
	name: string;
	isPrivate: boolean;
	topic?: string;
	members: string[];
	readOnly: boolean;
	encrypted: boolean;
	broadcast: boolean;
	federated: boolean;
	xmppFederated: boolean;
	isAbacManaged: boolean;
	attributes: IAbacAttributeDefinition[];
};

const getFederationHintKey = (federationModule: boolean, featureToggle: boolean, federationAccessPermission: boolean): TranslationKey => {
	if (!federationModule) {
		return 'error-this-is-a-premium-feature';
	}

	if (!featureToggle) {
		return 'Federation_Matrix_Federated_Description_disabled';
	}

	if (!federationAccessPermission) {
		return 'error-not-authorized-federation';
	}

	return 'Federation_Matrix_Federated_Description';
};

const getNameIcon = (isAbacManaged: boolean, isPrivate: boolean): ComponentProps<typeof Icon>['name'] => {
	if (isAbacManaged) {
		return 'hash-shield';
	}

	return isPrivate ? 'hashtag-lock' : 'hashtag';
};

const hasExternalMembers = (members: string[]): boolean => members.some((member) => member.startsWith('@'));

const useFederationOptions = () => {
	const federationEnabled = useIsFederationEnabled();
	const { data: federationModule = false } = useHasLicenseModule('federation');
	const federationAccessPermission = usePermission('access-federation');
	const canUseFederation = federationModule && federationEnabled && federationAccessPermission;
	const encryptedFederationEnabled = useSetting('Federation_Service_Join_Encrypted_Rooms', false);
	const canUseEncryptedFederation = canUseFederation && encryptedFederationEnabled;
	const federationFieldHint: TranslationKey = canUseEncryptedFederation
		? 'Federation_Matrix_Private_Channel_Description'
		: getFederationHintKey(federationModule, federationEnabled, federationAccessPermission);
	const xmppServerEnabled = useSetting('XMPP_Server_Enabled', false);
	const canUseXmpp = federationModule && xmppServerEnabled && federationAccessPermission;
	return { canUseFederation, canUseEncryptedFederation, federationFieldHint, canUseXmpp };
};

const CreateChannelModal = ({ teamId = '', mainRoom, onClose, reload, onSuccess, abac }: CreateChannelModalProps) => {
	const t = useTranslation();
	const canSetReadOnly = usePermissionWithScopedRoles('set-readonly', ['owner']);
	const e2eEnabled = useSetting('E2E_Enable');
	const namesValidation = useSetting('UTF8_Channel_Names_Validation', '[0-9a-zA-Z-_.]+');
	const allowSpecialNames = useSetting('UI_Allow_room_names_with_special_chars');
	const e2eEnabledForPrivateByDefault = useSetting('E2E_Enabled_Default_PrivateRooms') && e2eEnabled;
	const e2eEnforcedForPrivate = Boolean(useSetting('E2E_Force_Encryption_For_Private_Rooms')) && Boolean(e2eEnabled);

	const getEncryptedHint = useEncryptedRoomDescription('channel');

	const channelNameRegex = useMemo(() => new RegExp(`^${namesValidation}$`), [namesValidation]);

	const { canUseFederation, canUseEncryptedFederation, federationFieldHint, canUseXmpp } = useFederationOptions();

	const channelNameExists = useEndpoint('GET', '/v1/rooms.nameExists');
	const createChannel = useEndpoint('POST', '/v1/channels.create');
	const createPrivateChannel = useEndpoint('POST', '/v1/groups.create');

	const dispatchToastMessage = useToastMessageDispatch();

	const canOnlyCreateOneType = useCreateChannelTypePermission(mainRoom?._id);
	const canCreatePrivate = canOnlyCreateOneType !== 'c';

	const methods = useForm<CreateChannelModalPayload>({
		defaultValues: {
			members: [],
			name: '',
			topic: '',
			isPrivate: canOnlyCreateOneType ? canOnlyCreateOneType === 'p' : true,
			readOnly: false,
			encrypted: Boolean(e2eEnforcedForPrivate || e2eEnabledForPrivateByDefault),
			broadcast: false,
			federated: false,
			xmppFederated: false,
			isAbacManaged: Boolean(abac?.enforced),
			attributes: getInitialAbacAttributes(abac),
		},
	});

	const { handleSubmit, control, setValue, clearErrors } = methods;
	const { errors, isSubmitting } = useFormState({ control });

	const [isPrivate, broadcast, readOnly, federated, xmppFederated, encrypted, isAbacManaged, members, attributes] = useWatch({
		control,
		name: ['isPrivate', 'broadcast', 'readOnly', 'federated', 'xmppFederated', 'encrypted', 'isAbacManaged', 'members', 'attributes'],
	});

	const creationBlocked = isAbacCreationBlocked(abac, canCreatePrivate, federated || xmppFederated);
	const abacFlow = useAbacCreationFlow({ abac, isAbacManaged, members, attributes });

	useEffect(() => {
		if (isAbacManaged) {
			setValue('isPrivate', true);
		} else if (canOnlyCreateOneType) {
			setValue('isPrivate', canOnlyCreateOneType === 'p');
		}
	}, [isAbacManaged, canOnlyCreateOneType, setValue]);

	useEffect(() => {
		if (federated || xmppFederated) {
			setValue('isAbacManaged', false);
		} else if (abac?.enforced) {
			setValue('isAbacManaged', true);
		}
	}, [federated, xmppFederated, abac?.enforced, setValue]);

	useEffect(() => {
		if (xmppFederated) {
			setValue('encrypted', false);
		}
		if (federated || xmppFederated) {
			setValue('broadcast', false);
			setValue('readOnly', false);
		}
	}, [federated, xmppFederated, setValue]);

	// Matrix and XMPP federation are mutually exclusive on a single room
	useEffect(() => {
		if (federated) {
			setValue('xmppFederated', false);
		}
	}, [federated, setValue]);

	useEffect(() => {
		if (xmppFederated) {
			setValue('federated', false);
		}
	}, [xmppFederated, setValue]);

	useEffect(() => {
		if (!isPrivate) {
			setValue('encrypted', false);
		}
	}, [isPrivate, setValue]);

	useEffect(() => {
		if (isPrivate && e2eEnforcedForPrivate && !federated && !xmppFederated) {
			setValue('encrypted', true);
		}
	}, [isPrivate, e2eEnforcedForPrivate, federated, xmppFederated, setValue]);

	useEffect(() => {
		setValue('readOnly', broadcast);
	}, [broadcast, setValue]);

	const validateChannelName = async (name: string): Promise<string | undefined> => {
		if (!name) {
			return;
		}

		if (!allowSpecialNames && !channelNameRegex.test(name)) {
			return t('Name_cannot_have_special_characters');
		}

		const { exists } = await channelNameExists({ roomName: name });
		if (exists) {
			return t('Channel_already_exist', { channelName: name });
		}
	};

	const goToRoom = useGoToRoom();

	const handleCreateChannel = async ({
		name,
		members,
		readOnly,
		topic,
		broadcast,
		encrypted,
		federated,
		xmppFederated,
	}: CreateChannelModalPayload) => {
		let roomData;
		const params = {
			name,
			members,
			readOnly,
			extraData: {
				topic,
				broadcast,
				encrypted,
				...(federated && { federated }),
				...(xmppFederated && { xmppFederated }),
				...(teamId && { teamId }),
			},
		};

		let rid: string;
		try {
			if (isPrivate) {
				roomData = await createPrivateChannel({ ...params, ...(abacFlow.isManaged && { abacAttributes: abacFlow.attributeMap }) });
				rid = roomData.group._id;
				if (!teamId) goToRoom(roomData.group._id);
			} else {
				roomData = await createChannel(params);
				rid = roomData.channel._id;
				if (!teamId) goToRoom(roomData.channel._id);
			}

			dispatchToastMessage({ type: 'success', message: t('Room_has_been_created') });
			if ('skippedMembers' in roomData && roomData.skippedMembers?.length) {
				dispatchToastMessage({ type: 'info', message: t('ABAC_Members_Not_Added', { count: roomData.skippedMembers.length }) });
			}
			void onSuccess?.(rid);
			reload?.();
			onClose();
		} catch (error) {
			dispatchToastMessage({ type: 'error', message: error });
		}
	};

	const handleStepSubmit = handleSubmit((data) => abacFlow.submitStep(() => handleCreateChannel(data)));

	const e2eDisabled = !isPrivate || xmppFederated || (federated ? !canUseEncryptedFederation : !e2eEnabled || e2eEnforcedForPrivate);

	const getEncryptionHint = () => {
		if (!federated) {
			return getEncryptedHint({ isPrivate, encrypted });
		}
		if (!isPrivate) {
			return t('Encrypted_not_available', { roomType: t('channel') });
		}
		if (!canUseEncryptedFederation) {
			return t('Not_available_for_this_workspace');
		}
		return encrypted ? t('Federation_Matrix_Channel_encryption_hint') : t('Encrypted_messages_false');
	};

	const createChannelFormId = useId();

	const federatedField = (
		<Field>
			<FieldRow>
				<FieldLabel>{t('Federation_Matrix_Federated')}</FieldLabel>
				<Controller
					control={control}
					name='federated'
					render={({ field: { value, ...field } }) => (
						<ToggleSwitch
							{...field}
							checked={value}
							disabled={!canUseFederation || xmppFederated}
							onChange={(event) => {
								setValue('encrypted', false);
								if (event.target.checked) clearErrors('members');
								field.onChange(event);
							}}
						/>
					)}
				/>
			</FieldRow>
			<FieldHint>{t(federationFieldHint)}</FieldHint>
		</Field>
	);

	const xmppFederatedField = (
		<Field>
			<FieldRow>
				<FieldLabel>{t('XMPP_Federated')}</FieldLabel>
				<Controller
					control={control}
					name='xmppFederated'
					render={({ field: { value, ...field } }) => <ToggleSwitch {...field} checked={value} disabled={!canUseXmpp || federated} />}
				/>
			</FieldRow>
			<FieldHint>{t('XMPP_Federated_Description')}</FieldHint>
		</Field>
	);

	const securityFields = (
		<FieldGroup>
			<Box is='h5' fontScale='h5' color='titles-labels'>
				{t('Security_and_permissions')}
			</Box>
			{!abac && federatedField}
			{!abac && xmppFederatedField}
			<Field>
				<FieldRow>
					<FieldLabel>{t('Encrypted')}</FieldLabel>
					<Controller
						control={control}
						name='encrypted'
						render={({ field: { value, ...field } }) => <ToggleSwitch {...field} checked={value} disabled={e2eDisabled} />}
					/>
				</FieldRow>
				<FieldHint>{getEncryptionHint()}</FieldHint>
			</Field>
			<Field>
				<FieldRow>
					<FieldLabel>{t('Read_only')}</FieldLabel>
					<Controller
						control={control}
						name='readOnly'
						render={({ field: { value, ...field } }) => (
							<ToggleSwitch {...field} checked={value} disabled={!canSetReadOnly || broadcast || federated || xmppFederated} />
						)}
					/>
				</FieldRow>
				<FieldHint>{readOnly ? t('Read_only_field_hint_enabled', { roomType: 'channel' }) : t('Anyone_can_send_new_messages')}</FieldHint>
			</Field>
			<Field>
				<FieldRow>
					<FieldLabel>{t('Broadcast')}</FieldLabel>
					<Controller
						control={control}
						name='broadcast'
						render={({ field: { value, ...field } }) => <ToggleSwitch {...field} checked={value} disabled={federated || xmppFederated} />}
					/>
				</FieldRow>
				{broadcast && <FieldHint>{t('Broadcast_hint_enabled', { roomType: 'channel' })}</FieldHint>}
			</Field>
		</FieldGroup>
	);

	return (
		<FormProvider {...methods}>
			<Modal aria-labelledby={`${createChannelFormId}-title`} onSubmit={handleStepSubmit} formId={createChannelFormId}>
				<ModalHeader>
					<ModalTitle id={`${createChannelFormId}-title`}>{t('Create_channel')}</ModalTitle>
					<ModalClose tabIndex={-1} title={t('Close')} onClick={onClose} />
				</ModalHeader>
				<CreateRoomSteps
					abac={abac}
					flow={abacFlow}
					security={securityFields}
					onCancel={onClose}
					submitDisabled={creationBlocked}
					isSubmitting={isSubmitting}
					details={
						<Box display='flex' flexDirection='column' gap={16} marginBlockEnd={24}>
							{creationBlocked && (
								<Callout type='danger'>
									{t(canUseFederation || canUseXmpp ? 'ABAC_Room_Creation_Federated_Only' : 'ABAC_Room_Creation_Not_Allowed')}
								</Callout>
							)}
							<FieldGroup>
								<Field>
									<FieldLabel required>{t('Name')}</FieldLabel>
									<FieldRow>
										<Controller
											control={control}
											name='name'
											rules={{
												required: t('Required_field', { field: t('Name') }),
												validate: (value) => validateChannelName(value),
											}}
											render={({ field }) => (
												<TextInput
													{...field}
													error={errors.name?.message}
													endAddon={<Icon name={getNameIcon(abacFlow.isManaged, isPrivate)} size='x20' />}
													aria-required='true'
												/>
											)}
										/>
									</FieldRow>
									{errors.name && <FieldError>{errors.name.message}</FieldError>}
									{!allowSpecialNames && <FieldHint>{t('No_spaces_or_special_characters')}</FieldHint>}
								</Field>
								<Field>
									<FieldLabel>{t('Topic')}</FieldLabel>
									<FieldRow>
										<Controller control={control} name='topic' render={({ field }) => <TextInput {...field} />} />
									</FieldRow>
									<FieldHint>{t('Displayed_next_to_name')}</FieldHint>
								</Field>
								<Field>
									<FieldLabel>{t('Members')}</FieldLabel>
									<Controller
										control={control}
										name='members'
										rules={{
											validate: (members) =>
												!federated && hasExternalMembers(members) ? t('You_cannot_add_external_users_to_non_federated_room') : true,
										}}
										render={({ field }) => (
											<UserAutoCompleteMultiple
												{...field}
												federated={federated}
												xmpp={xmppFederated}
												placeholder={t('Add_people')}
												error={errors.members?.message}
												blurOnSelect
											/>
										)}
									/>
									{errors.members && <FieldError>{errors.members.message}</FieldError>}
								</Field>
								{abac && <AbacManagedField abac={abac} canCreatePrivate={canCreatePrivate} federated={federated || xmppFederated} />}
								{abac && federatedField}
								{abac && xmppFederatedField}
								<Field>
									<FieldRow>
										<FieldLabel>{t('Private')}</FieldLabel>
										<Controller
											control={control}
											name='isPrivate'
											render={({ field: { value, ...field } }) => (
												<ToggleSwitch
													{...field}
													checked={isAbacManaged || (canOnlyCreateOneType ? canOnlyCreateOneType === 'p' : value)}
													disabled={isAbacManaged || !!canOnlyCreateOneType}
												/>
											)}
										/>
									</FieldRow>
									<FieldHint>{isPrivate ? t('People_can_only_join_by_being_invited') : t('Anyone_can_access')}</FieldHint>
								</Field>
							</FieldGroup>
						</Box>
					}
				/>
			</Modal>
		</FormProvider>
	);
};

export default CreateChannelModal;
