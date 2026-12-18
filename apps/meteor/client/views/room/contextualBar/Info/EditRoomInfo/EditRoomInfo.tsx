/* oxlint-disable complexity */
import type { IRoomWithRetentionPolicy } from '@rocket.chat/core-typings';
import { isPrivateRoom, isPublicRoom, isRoomFederated } from '@rocket.chat/core-typings';
import type { SelectOption } from '@rocket.chat/fuselage';
import {
	FieldError,
	Field,
	FieldRow,
	FieldLabel,
	FieldHint,
	TextInput,
	PasswordInput,
	ToggleSwitch,
	MultiSelect,
	Accordion,
	Callout,
	NumberInput,
	Select,
	FieldGroup,
	Button,
	ButtonGroup,
	Stack,
	TextAreaInput,
	AccordionItem,
	Text,
} from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import {
	ContextualbarHeader,
	ContextualbarBack,
	ContextualbarTitle,
	ContextualbarClose,
	ContextualbarScrollableContent,
	ContextualbarFooter,
	ContextualbarDialog,
	ExternalLink,
	GenericModal,
	getDirtyFields,
	links,
} from '@rocket.chat/ui-client';
import { useSetting, useToastMessageDispatch, useEndpoint, useSetModal } from '@rocket.chat/ui-contexts';
import { useQueryClient } from '@tanstack/react-query';
import type { ChangeEvent, Key } from 'react';
import { useId, useMemo, useState } from 'react';
import { useForm, Controller, useWatch, useFormState } from 'react-hook-form';
import { Trans, useTranslation } from 'react-i18next';

import { MessageTypesValues } from '../../../../../../lib/MessageTypes';
import AbacAttributesRemovalWarning from '../../../../../components/ABAC/AbacAttributesRemovalWarning';
import RoomAvatarEditor from '../../../../../components/avatar/RoomAvatarEditor';
import ModalCalloutContent from '../../../../../components/ModalCalloutContent';
import { isValidTimespan, msToTimeUnit, timeUnitToMs, TIMEUNIT } from '../../../../../lib/convertTimeUnit';
import { roomsQueryKeys } from '../../../../../lib/queryKeys';
import { getRoomTypeHint } from '../../../../../lib/rooms/getRoomTypeHint';
import { useIsABACManagedRoom } from '../../../../admin/ABAC/hooks/useIsABACManagedRoom';
import { getHighestTimeUnit } from '../../../../admin/settings/Setting/inputs/TimespanSettingInput';
import { useArchiveRoom } from '../../../../hooks/roomActions/useArchiveRoom';
import { useRetentionPolicy } from '../../../hooks/useRetentionPolicy';
import type { EditRoomInfoFormData } from './useEditRoomInitialValues';
import { useEditRoomInitialValues } from './useEditRoomInitialValues';
import { useEditRoomPermissions } from './useEditRoomPermissions';

export type EditRoomInfoProps = {
	room: IRoomWithRetentionPolicy;
	onClickClose: () => void;
	onClickBack: () => void;
};

const getRetentionSetting = (roomType: IRoomWithRetentionPolicy['t']): string => {
	switch (roomType) {
		case 'd':
			return 'RetentionPolicy_TTL_DMs';
		case 'p':
			return 'RetentionPolicy_TTL_Groups';
		case 'c':
		default:
			return 'RetentionPolicy_TTL_Channels';
	}
};

const EditRoomInfo = ({ room, onClickClose, onClickBack }: EditRoomInfoProps) => {
	const query = useQueryClient();
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();
	const setModal = useSetModal();
	const isFederated = isRoomFederated(room);
	const isAbacManaged = useIsABACManagedRoom(room);
	// oxlint-disable-next-line no-nested-ternary
	const roomType = 'prid' in room ? 'discussion' : room.teamMain ? 'team' : 'channel';

	const retentionPolicy = useRetentionPolicy(room);
	const retentionMaxAgeDefault = msToTimeUnit(TIMEUNIT.days, useSetting(getRetentionSetting(room.t), 2592000000)) ?? 30;
	const defaultValues = useEditRoomInitialValues(room);
	const initialRetentionMaxAge = defaultValues.retentionMaxAge ?? retentionMaxAgeDefault;
	const initialRetentionMaxAgeUnit = isValidTimespan(initialRetentionMaxAge)
		? getHighestTimeUnit(Math.round(timeUnitToMs(TIMEUNIT.days, initialRetentionMaxAge)))
		: TIMEUNIT.days;
	const [retentionMaxAgeUnit, setRetentionMaxAgeUnit] = useState(initialRetentionMaxAgeUnit);
	const daysToRetentionUnit = (days: number, unit = retentionMaxAgeUnit) =>
		isValidTimespan(days) ? Math.round(msToTimeUnit(unit, timeUnitToMs(TIMEUNIT.days, days))) : days;
	const retentionUnitToDays = (amount: number, unit = retentionMaxAgeUnit) => msToTimeUnit(TIMEUNIT.days, timeUnitToMs(unit, amount));
	const namesValidation = useSetting('UTF8_Channel_Names_Validation', '[0-9a-zA-Z-_.]+');
	const allowSpecialNames = useSetting('UI_Allow_room_names_with_special_chars');
	const checkTeamNameExists = useEndpoint('GET', '/v1/rooms.nameExists');

	const teamNameRegex = useMemo(() => {
		if (allowSpecialNames) {
			return null;
		}

		return new RegExp(`^${namesValidation}$`);
	}, [allowSpecialNames, namesValidation]);

	const { reset, control, handleSubmit, getFieldState } = useForm<EditRoomInfoFormData>({ defaultValues });
	const { isDirty, dirtyFields, errors, isSubmitting } = useFormState({ control });

	const sysMesOptions: SelectOption[] = useMemo(() => MessageTypesValues.map(({ key, i18nLabel }) => [key, t(i18nLabel)]), [t]);
	const timeUnitOptions: SelectOption[] = useMemo(() => Object.values(TIMEUNIT).map((unit) => [unit, t(unit)]), [t]);

	const { isDirty: isRoomNameDirty } = getFieldState('roomName');

	const watched = useWatch({ control });
	const readOnly = watched.readOnly ?? false;
	const archived = watched.archived ?? false;
	const joinCodeRequired = watched.joinCodeRequired ?? false;
	const hideSysMes = watched.hideSysMes ?? false;
	const retentionEnabled = watched.retentionEnabled ?? false;
	const retentionOverrideGlobal = watched.retentionOverrideGlobal ?? false;
	const reactWhenReadOnly = watched.reactWhenReadOnly ?? false;
	const roomTypeP = useWatch({ control, name: 'roomType' });

	const {
		canChangeType,
		canSetReadOnly,
		canSetReactWhenReadOnly,
		canEditRoomRetentionPolicy,
		canArchiveOrUnarchive,
		canViewName,
		canViewTopic,
		canViewAnnouncement,
		canViewArchived,
		canViewDescription,
		canViewType,
		canViewReadOnly,
		canViewHideSysMes,
		canViewJoinCode,
	} = useEditRoomPermissions(room);

	const changeArchiving = archived !== !!room.archived;

	const saveAction = useEndpoint('POST', '/v1/rooms.saveRoomSettings');

	const handleArchive = useArchiveRoom(room);

	// TODO: add payload validation
	const handleUpdateRoomData = useStableCallback(
		async ({
			hideSysMes,
			joinCodeRequired,
			retentionEnabled,
			retentionOverrideGlobal,
			retentionMaxAge,
			retentionExcludePinned,
			retentionFilesOnly,
			retentionIgnoreThreads,
			...formData
		}: EditRoomInfoFormData) => {
			const data = getDirtyFields<Partial<typeof defaultValues>>(formData, dirtyFields);
			delete data.archived;

			try {
				await saveAction({
					rid: room._id,
					...data,
					...((data.joinCode || 'joinCodeRequired' in data) && { joinCode: joinCodeRequired ? data.joinCode : '' }),
					...((dirtyFields.hideSysMes || dirtyFields.systemMessages) && {
						systemMessages: hideSysMes ? (data.systemMessages ?? defaultValues.systemMessages) : [],
					}),
					retentionEnabled,
					retentionOverrideGlobal,
					...(retentionEnabled &&
						retentionOverrideGlobal && {
							retentionMaxAge,
							retentionExcludePinned,
							retentionFilesOnly,
							retentionIgnoreThreads,
						}),
				});

				await query.invalidateQueries({ queryKey: roomsQueryKeys.info(room._id) });
				dispatchToastMessage({ type: 'success', message: t('Room_updated_successfully') });
				onClickClose();
			} catch (error) {
				dispatchToastMessage({ type: 'error', message: error });
			}
		},
	);

	const removesAbacAttributes = isPrivateRoom(room) && isPublicRoom({ t: roomTypeP }) && !!room.abacAttributes?.length;

	const handleSave = useStableCallback((data: EditRoomInfoFormData) => {
		const save = () =>
			Promise.all([isDirty ? handleUpdateRoomData(data) : Promise.resolve(), changeArchiving ? handleArchive() : Promise.resolve()]);

		if (!removesAbacAttributes) {
			return save();
		}

		setModal(
			<GenericModal
				variant='warning'
				title={t('Confirmation')}
				confirmText={t('Save')}
				onConfirm={async () => {
					setModal(null);
					await save();
				}}
				onCancel={() => setModal(null)}
				onClose={() => setModal(null)}
			>
				<ModalCalloutContent>
					<AbacAttributesRemovalWarning />
				</ModalCalloutContent>
			</GenericModal>,
		);
	});

	const validateName = async (name: string): Promise<string | undefined> => {
		if (!name || !isRoomNameDirty) return;
		if (roomType === 'discussion') return;

		if (teamNameRegex && !teamNameRegex?.test(name)) {
			return t('Name_cannot_have_special_characters');
		}

		const { exists } = await checkTeamNameExists({ roomName: name });
		if (exists) {
			return t('Teams_Errors_Already_exists', { name });
		}
	};

	const formId = useId();
	const roomNameField = useId();
	const roomDescriptionField = useId();
	const roomAnnouncementField = useId();
	const roomTopicField = useId();
	const roomTypeField = useId();
	const readOnlyField = useId();
	const reactWhenReadOnlyField = useId();
	const archivedField = useId();
	const joinCodeRequiredField = useId();
	const hideSysMesField = useId();
	const retentionEnabledField = useId();
	const retentionOverrideGlobalField = useId();
	const retentionMaxAgeField = useId();
	const retentionExcludePinnedField = useId();
	const retentionFilesOnlyField = useId();
	const retentionIgnoreThreads = useId();

	const showAdvancedSettings = canViewReadOnly || readOnly || canViewArchived || canViewJoinCode || canViewHideSysMes;
	const showRetentionPolicy = canEditRoomRetentionPolicy && retentionPolicy?.enabled;

	const showAccordion = showAdvancedSettings || showRetentionPolicy;

	const title = useMemo(
		() =>
			({
				team: t('Edit_team'),
				channel: t('Edit_channel'),
				discussion: t('Edit_discussion'),
			})[roomType],
		[roomType, t],
	);

	return (
		<ContextualbarDialog>
			<ContextualbarHeader>
				{onClickBack && <ContextualbarBack onClick={onClickBack} />}
				<ContextualbarTitle>{title}</ContextualbarTitle>
				{onClickClose && <ContextualbarClose onClick={onClickClose} />}
			</ContextualbarHeader>
			<ContextualbarScrollableContent padding='x24' is='form' id={formId} onSubmit={handleSubmit(handleSave)}>
				<Stack direction='row' justify='center'>
					<Controller
						control={control}
						name='roomAvatar'
						render={({ field: { onChange, value } }) => <RoomAvatarEditor room={room} roomAvatar={value} onChangeAvatar={onChange} />}
					/>
				</Stack>
				<FieldGroup>
					<Field>
						<FieldLabel htmlFor={roomNameField} required>
							{t('Name')}
						</FieldLabel>
						<FieldRow>
							<Controller
								name='roomName'
								control={control}
								rules={{
									required: t('Required_field', { field: t('Name') }),
									validate: (value) => validateName(value),
								}}
								render={({ field }) => (
									<TextInput
										id={roomNameField}
										{...field}
										disabled={!canViewName}
										aria-invalid={errors.roomName ? 'true' : 'false'}
										aria-describedby={`${roomNameField}-error`}
										aria-required='true'
									/>
								)}
							/>
						</FieldRow>
						{errors.roomName && <FieldError id={`${roomNameField}-error`}>{errors.roomName.message}</FieldError>}
					</Field>
					{canViewTopic && (
						<Field>
							<FieldLabel htmlFor={roomTopicField}>{t('Topic')}</FieldLabel>
							<FieldRow>
								<Controller
									name='roomTopic'
									control={control}
									render={({ field }) => (
										<TextInput id={roomTopicField} aria-describedby={`${roomTopicField}-hint`} {...field} disabled={isAbacManaged} />
									)}
								/>
							</FieldRow>
							<FieldRow>
								<FieldHint id={`${roomTopicField}-hint`}>{t('Displayed_next_to_name')}</FieldHint>
							</FieldRow>
						</Field>
					)}
					{canViewAnnouncement && (
						<Field>
							<FieldLabel htmlFor={roomAnnouncementField}>{t('Announcement')}</FieldLabel>
							<FieldRow>
								<Controller
									name='roomAnnouncement'
									control={control}
									render={({ field }) => (
										<TextInput
											id={roomAnnouncementField}
											aria-describedby={`${roomAnnouncementField}-hint`}
											{...field}
											disabled={isFederated || isAbacManaged}
										/>
									)}
								/>
							</FieldRow>
							<FieldRow>
								<FieldHint id={`${roomAnnouncementField}-hint`}>{t('Information_to_keep_top_of_mind')}</FieldHint>
							</FieldRow>
						</Field>
					)}
					{canViewDescription && (
						<Field>
							<FieldLabel htmlFor={roomDescriptionField}>{t('Description')}</FieldLabel>
							<FieldRow>
								<Controller
									name='roomDescription'
									control={control}
									render={({ field }) => (
										<TextAreaInput id={roomDescriptionField} {...field} disabled={isFederated || isAbacManaged} rows={4} />
									)}
								/>
							</FieldRow>
						</Field>
					)}
					{canViewType && (
						<Field>
							<FieldRow>
								<FieldLabel htmlFor={roomTypeField}>{t('Private')}</FieldLabel>
								<Controller
									control={control}
									name='roomType'
									render={({ field: { name, onBlur, onChange, value, ref } }) => (
										<ToggleSwitch
											id={roomTypeField}
											ref={ref}
											name={name}
											onBlur={onBlur}
											disabled={!canChangeType || isFederated || isAbacManaged}
											checked={value === 'p'}
											onChange={() => onChange(value === 'p' ? 'c' : 'p')}
											aria-describedby={`${roomTypeField}-hint`}
										/>
									)}
								/>
							</FieldRow>
							<FieldRow>
								<FieldHint id={`${roomTypeField}-hint`}>
									{isAbacManaged && t('ABAC_Managed_Room_Stays_Private_Hint')}
									{!isAbacManaged && t(getRoomTypeHint(room, roomTypeP))}
								</FieldHint>
							</FieldRow>
						</Field>
					)}
				</FieldGroup>
				{showAccordion && (
					<Accordion>
						{showAdvancedSettings && (
							<AccordionItem title={t('Advanced_settings')}>
								<FieldGroup>
									<Text is='h5' fontScale='h5' color='titles-labels'>
										{t('Security_and_permissions')}
									</Text>
									{canViewReadOnly && (
										<Field>
											<FieldRow>
												<FieldLabel htmlFor={readOnlyField}>{t('Read_only')}</FieldLabel>
												<Controller
													control={control}
													name='readOnly'
													render={({ field: { value, ...field } }) => (
														<ToggleSwitch
															id={readOnlyField}
															{...field}
															checked={value}
															disabled={!canSetReadOnly || isFederated}
															aria-describedby={`${readOnlyField}-hint`}
														/>
													)}
												/>
											</FieldRow>
											<FieldHint id={`${readOnlyField}-hint`}>
												{readOnly ? t('Read_only_field_hint_enabled', { roomType }) : t('Read_only_field_hint_disabled')}
											</FieldHint>
										</Field>
									)}
									{readOnly && (
										<Field>
											<FieldRow>
												<FieldLabel htmlFor={reactWhenReadOnlyField}>{t('React_when_read_only')}</FieldLabel>
												<Controller
													control={control}
													name='reactWhenReadOnly'
													render={({ field: { value, ...field } }) => (
														<ToggleSwitch
															id={reactWhenReadOnlyField}
															{...field}
															disabled={!canSetReactWhenReadOnly}
															checked={value}
															aria-describedby={`${reactWhenReadOnlyField}-hint`}
														/>
													)}
												/>
											</FieldRow>
											<FieldRow>
												<FieldHint id={`${reactWhenReadOnlyField}-hint`}>
													{reactWhenReadOnly ? t('Anyone_can_react_to_messages') : t('Only_authorized_users_can_react_to_messages')}
												</FieldHint>
											</FieldRow>
										</Field>
									)}
									{canViewArchived && (
										<Field>
											<FieldRow>
												<FieldLabel htmlFor={archivedField}>{t('Room_archivation_state_true')}</FieldLabel>
												<Controller
													control={control}
													name='archived'
													render={({ field: { value, ...field } }) => (
														<ToggleSwitch
															id={archivedField}
															aria-describedby={`${archivedField}-hint`}
															{...field}
															disabled={!canArchiveOrUnarchive}
															checked={value}
														/>
													)}
												/>
											</FieldRow>
											{archived && (
												<FieldRow>
													<FieldHint id={`${archivedField}-hint`}>{t('New_messages_cannot_be_sent')}</FieldHint>
												</FieldRow>
											)}
										</Field>
									)}
									{canViewJoinCode && (
										<Field>
											<FieldRow>
												<FieldLabel htmlFor={joinCodeRequiredField}>{t('Password_to_access')}</FieldLabel>
												<Controller
													control={control}
													name='joinCodeRequired'
													render={({ field: { value, ...field } }) => (
														<ToggleSwitch id={joinCodeRequiredField} {...field} disabled={isFederated} checked={value} />
													)}
												/>
											</FieldRow>
											{joinCodeRequired && (
												<FieldRow>
													<Controller
														name='joinCode'
														control={control}
														render={({ field }) => (
															<PasswordInput {...field} placeholder={t('Reset_password')} disabled={!joinCodeRequired} />
														)}
													/>
												</FieldRow>
											)}
										</Field>
									)}
									{canViewHideSysMes && (
										<Field>
											<FieldRow>
												<FieldLabel htmlFor={hideSysMesField}>{t('Hide_System_Messages')}</FieldLabel>
												<Controller
													control={control}
													name='hideSysMes'
													render={({ field: { value, ...field } }) => (
														<ToggleSwitch
															id={hideSysMesField}
															{...field}
															checked={value}
															disabled={isFederated}
															aria-describedby={`${hideSysMesField}-hint`}
														/>
													)}
												/>
											</FieldRow>
											<FieldRow>
												<Controller
													control={control}
													name='systemMessages'
													render={({ field }) => (
														<MultiSelect
															{...field}
															options={sysMesOptions}
															disabled={!hideSysMes || isFederated}
															placeholder={t('Select_messages_to_hide')}
															aria-label={t('Select_messages_to_hide')}
															aria-describedby={`${hideSysMesField}-hint`}
														/>
													)}
												/>
											</FieldRow>
											<FieldRow>
												<FieldHint id={`${hideSysMesField}-hint`}>{t('Hide_System_Messages_Hint')}</FieldHint>
											</FieldRow>
										</Field>
									)}
								</FieldGroup>
							</AccordionItem>
						)}
						{showRetentionPolicy && (
							<AccordionItem title={t('RetentionPolicy')}>
								<FieldGroup>
									<Field>
										<FieldRow>
											<FieldLabel htmlFor={retentionEnabledField}>{t('RetentionPolicyRoom_Enabled')}</FieldLabel>
											<Controller
												control={control}
												name='retentionEnabled'
												render={({ field: { value, ...field } }) => <ToggleSwitch id={retentionEnabledField} {...field} checked={value} />}
											/>
										</FieldRow>
									</Field>
									<Field>
										<FieldRow>
											<FieldLabel htmlFor={retentionOverrideGlobalField}>{t('RetentionPolicyRoom_OverrideGlobal')}</FieldLabel>
											<Controller
												control={control}
												name='retentionOverrideGlobal'
												render={({ field: { value, ...field } }) => (
													<ToggleSwitch id={retentionOverrideGlobalField} {...field} disabled={!retentionEnabled} checked={value} />
												)}
											/>
										</FieldRow>
									</Field>
									{retentionOverrideGlobal && (
										<>
											<Callout type='warning'>
												<Text is='p' fontScale='p2b'>
													{t('RetentionPolicy_Warning_Title')}
												</Text>
												<Text is='p'>
													<Trans
														i18nKey='RetentionPolicyRoom_ReadTheDocs'
														components={{ docsLink: <ExternalLink to={links.retentionPolicy} /> }}
													/>
												</Text>
											</Callout>
											<Field>
												<FieldLabel htmlFor={retentionMaxAgeField}>{t('RetentionPolicyRoom_DeleteOlderThan')}</FieldLabel>
												<Controller
													control={control}
													name='retentionMaxAge'
													render={({ field: { value, onChange, ...field } }) => (
														<>
															<FieldRow>
																<NumberInput
																	id={retentionMaxAgeField}
																	{...field}
																	value={daysToRetentionUnit(value)}
																	placeholder={String(daysToRetentionUnit(retentionMaxAgeDefault))}
																	onChange={(e: ChangeEvent<HTMLInputElement>) =>
																		onChange(retentionUnitToDays(Math.max(0, Math.round(Number(e.currentTarget.value)) || 0)))
																	}
																/>
															</FieldRow>
															<FieldRow>
																<Select
																	aria-label={t('Setting_time_unit', { setting: t('RetentionPolicyRoom_DeleteOlderThan') })}
																	value={retentionMaxAgeUnit}
																	options={timeUnitOptions}
																	onChange={(nextUnit: Key) => {
																		onChange(retentionUnitToDays(daysToRetentionUnit(value), nextUnit as TIMEUNIT));
																		setRetentionMaxAgeUnit(nextUnit as TIMEUNIT);
																	}}
																/>
															</FieldRow>
														</>
													)}
												/>
											</Field>
											<Field>
												<FieldRow>
													<FieldLabel htmlFor={retentionFilesOnlyField}>{t('RetentionPolicy_FilesOnly')}</FieldLabel>
													<Controller
														control={control}
														name='retentionFilesOnly'
														render={({ field: { value, ...field } }) => (
															<ToggleSwitch
																id={retentionFilesOnlyField}
																{...field}
																checked={value}
																aria-describedby={`${retentionFilesOnlyField}-hint`}
															/>
														)}
													/>
												</FieldRow>
												<FieldHint id={`${retentionFilesOnlyField}-hint`}>{t('RetentionPolicy_FilesOnly_Description')}</FieldHint>
											</Field>
											<Field>
												<FieldRow>
													<FieldLabel htmlFor={retentionExcludePinnedField}>{t('RetentionPolicyRoom_DeletePinned')}</FieldLabel>
													<Controller
														control={control}
														name='retentionExcludePinned'
														render={({ field: { value, onChange, ...field } }) => (
															<ToggleSwitch
																id={retentionExcludePinnedField}
																{...field}
																checked={!value}
																onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(!event.currentTarget.checked)}
															/>
														)}
													/>
												</FieldRow>
											</Field>
											<Field>
												<FieldRow>
													<FieldLabel htmlFor={retentionIgnoreThreads}>{t('RetentionPolicyRoom_DeleteThreads')}</FieldLabel>
													<Controller
														control={control}
														name='retentionIgnoreThreads'
														render={({ field: { value, onChange, ...field } }) => (
															<ToggleSwitch
																id={retentionIgnoreThreads}
																{...field}
																checked={!value}
																onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(!event.currentTarget.checked)}
															/>
														)}
													/>
												</FieldRow>
											</Field>
										</>
									)}
								</FieldGroup>
							</AccordionItem>
						)}
					</Accordion>
				)}
			</ContextualbarScrollableContent>
			<ContextualbarFooter>
				<ButtonGroup stretch>
					<Button
						type='reset'
						disabled={!isDirty || isSubmitting}
						onClick={() => {
							reset(defaultValues);
							setRetentionMaxAgeUnit(initialRetentionMaxAgeUnit);
						}}
					>
						{t('Reset')}
					</Button>
					<Button form={formId} type='submit' variant='primary' loading={isSubmitting} disabled={!isDirty}>
						{t('Save')}
					</Button>
				</ButtonGroup>
			</ContextualbarFooter>
		</ContextualbarDialog>
	);
};

export default EditRoomInfo;
