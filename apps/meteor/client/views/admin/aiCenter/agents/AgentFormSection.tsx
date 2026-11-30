import {
	Button,
	ButtonGroup,
	Callout,
	CheckBox,
	Field,
	FieldGroup,
	FieldHint,
	FieldLabel,
	FieldRow,
	Select,
	Stack,
	Text,
	TextAreaInput,
	TextInput,
} from '@rocket.chat/fuselage';
import type { AiAgentRoomOption, AiAgentSummary, AiEngineCreateBlockedReason, AiEngineSeatCounts } from '@rocket.chat/rest-typings';
import type { FormEvent, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import AgentToolPicker from './AgentToolPicker';
import { formatActionErrorMessage } from './refusalMessages';

export type AgentFormMode = 'create' | 'retry' | 'edit';

export const getFormMode = (editTarget: AiAgentSummary | null, retryTarget: AiAgentSummary | null): AgentFormMode => {
	if (editTarget) {
		return 'edit';
	}
	if (retryTarget) {
		return 'retry';
	}
	return 'create';
};

const getSubmitLabelKey = (mode: AgentFormMode): 'AI_Agents_edit_save_action' | 'AI_Agents_retry_action' | 'AI_Agents_create_action' => {
	if (mode === 'edit') {
		return 'AI_Agents_edit_save_action';
	}
	if (mode === 'retry') {
		return 'AI_Agents_retry_action';
	}
	return 'AI_Agents_create_action';
};

const CREATE_BLOCKED_COPY: Record<
	Exclude<AiEngineCreateBlockedReason, 'engine-report-stale'>,
	{
		titleKey:
			'AI_Agents_create_blocked_engine_unconfirmed_title' | 'AI_Agents_create_blocked_no_seats_title' | 'AI_Agents_no_places_free_title';
		descriptionKey:
			| 'AI_Agents_create_blocked_engine_unconfirmed_description'
			| 'AI_Agents_create_blocked_no_seats_description'
			| 'AI_Agents_no_places_free_description';
	}
> = {
	'engine-unconfirmed': {
		titleKey: 'AI_Agents_create_blocked_engine_unconfirmed_title',
		descriptionKey: 'AI_Agents_create_blocked_engine_unconfirmed_description',
	},
	'no-seats-registered': {
		titleKey: 'AI_Agents_create_blocked_no_seats_title',
		descriptionKey: 'AI_Agents_create_blocked_no_seats_description',
	},
	'no-places-free': {
		titleKey: 'AI_Agents_no_places_free_title',
		descriptionKey: 'AI_Agents_no_places_free_description',
	},
};

const getCreateBlockedCopy = (mode: AgentFormMode, reason: AiEngineCreateBlockedReason | undefined) => {
	if (mode !== 'create' || !reason || reason === 'engine-report-stale') {
		return null;
	}
	return CREATE_BLOCKED_COPY[reason];
};

const getFormHeading = (
	editTarget: AiAgentSummary | null,
	retryTarget: AiAgentSummary | null,
	t: ReturnType<typeof useTranslation>['t'],
): string => {
	if (editTarget) {
		return t('AI_Agents_edit_heading', { name: editTarget.name ?? editTarget.seatId, seatId: editTarget.seatId });
	}
	if (retryTarget) {
		return t('AI_Agents_retry_heading', { seatId: retryTarget.seatId });
	}
	return t('AI_Agents_create_heading');
};

const getBlockedCallout = (mode: AgentFormMode, activeEngine: AiEngineSeatCounts | undefined) => {
	if (!activeEngine) {
		return null;
	}
	if (activeEngine.reportStale) {
		return {
			titleKey: 'AI_Agents_report_stale_title' as const,
			descriptionKey: 'AI_Agents_report_stale_description' as const,
		};
	}
	return getCreateBlockedCopy(mode, activeEngine.capacity.createBlockedReason);
};

const isCreateFormBlocked = (mode: AgentFormMode, activeEngine: AiEngineSeatCounts | undefined): boolean =>
	mode === 'create' && (!activeEngine || activeEngine.reportStale || !activeEngine.capacity.canCreate);

const shouldShowEngineSelector = (mode: AgentFormMode, isCreateBlocked: boolean, engineCount: number): boolean =>
	mode === 'create' && (isCreateBlocked ? engineCount > 1 : engineCount > 0);

const getEditErrorText = (editInfoError: unknown, t: ReturnType<typeof useTranslation>['t']): string | null => {
	if (!editInfoError) {
		return null;
	}
	const message = formatActionErrorMessage(editInfoError);
	return typeof message === 'string' ? message : t('AI_Agents_load_error');
};

const getHiddenRoomsLabel = (hiddenRoomCount: number, t: ReturnType<typeof useTranslation>['t']): string =>
	hiddenRoomCount === 1 ? t('AI_Agents_hidden_room_kept_one') : t('AI_Agents_hidden_rooms_kept', { count: hiddenRoomCount });

type AgentFormSectionProps = {
	engines: AiEngineSeatCounts[];
	activeEngine: AiEngineSeatCounts | undefined;
	editTarget: AiAgentSummary | null;
	retryTarget: AiAgentSummary | null;
	isEditInfoPending: boolean;
	editInfoError: unknown;
	name: string;
	instructions: string;
	selectedRoute: string;
	selectedRooms: string[];
	selectedTools: string[];
	roomOptions: AiAgentRoomOption[];
	hiddenRoomCount: number;
	canSubmit: boolean;
	onSelectEngine: (engineId: string) => void;
	onNameChange: (value: string) => void;
	onInstructionsChange: (value: string) => void;
	onRouteChange: (value: string) => void;
	onToolsChange: (value: string[]) => void;
	onToggleRoom: (roomId: string) => void;
	onSubmit: (event: FormEvent) => void;
	onCancel: () => void;
};

const AgentFormSection = ({
	engines,
	activeEngine,
	editTarget,
	retryTarget,
	isEditInfoPending,
	editInfoError,
	name,
	instructions,
	selectedRoute,
	selectedRooms,
	selectedTools,
	roomOptions,
	hiddenRoomCount,
	canSubmit,
	onSelectEngine,
	onNameChange,
	onInstructionsChange,
	onRouteChange,
	onToolsChange,
	onToggleRoom,
	onSubmit,
	onCancel,
}: AgentFormSectionProps): ReactElement | null => {
	const { t } = useTranslation();
	const mode = getFormMode(editTarget, retryTarget);
	const formTarget = editTarget ?? retryTarget;
	const editErrorText = editTarget ? getEditErrorText(editInfoError, t) : null;
	const blockedCallout = getBlockedCallout(mode, activeEngine);
	const isCreateBlocked = isCreateFormBlocked(mode, activeEngine);
	const showEngineSelector = shouldShowEngineSelector(mode, isCreateBlocked, engines.length);
	const showHiddenRoomsNote = Boolean(editTarget) && hiddenRoomCount > 0;
	const formHeading = getFormHeading(editTarget, retryTarget, t);

	if (mode === 'create' && !activeEngine) {
		return null;
	}

	return (
		<Stack is='form' gap={12} onSubmit={onSubmit}>
			<Text is='h2' fontScale='h3'>
				{formHeading}
			</Text>
			{blockedCallout && (
				<Stack id='ai-agents-create-blocked'>
					<Callout type='warning' title={t(blockedCallout.titleKey)}>
						{t(blockedCallout.descriptionKey)}
					</Callout>
				</Stack>
			)}
			{editTarget && isEditInfoPending && <Text>{t('Loading')}</Text>}
			{editErrorText && (
				<Callout type='danger' title={t('Error')}>
					{editErrorText}
				</Callout>
			)}
			{(showEngineSelector || !isCreateBlocked) && (
				<FieldGroup>
					{showEngineSelector && (
						<Field>
							<FieldLabel>{t('AI_Agents_engine_label')}</FieldLabel>
							<FieldRow>
								<Select
									aria-label={t('AI_Agents_engine_label')}
									value={activeEngine?.engineId ?? ''}
									onChange={(value) => onSelectEngine(String(value))}
									options={engines.map((engine) => [engine.engineId, engine.engineName])}
								/>
							</FieldRow>
						</Field>
					)}
					{!isCreateBlocked && (
						<>
							{!editTarget && (
								<Field>
									<FieldLabel>{t('Name')}</FieldLabel>
									<FieldRow>
										<TextInput
											aria-label={t('Name')}
											value={name}
											onChange={(e) => onNameChange((e.target as HTMLInputElement).value)}
											maxLength={64}
										/>
									</FieldRow>
								</Field>
							)}
							<Field>
								<FieldLabel>{t('AI_Agents_instructions_label')}</FieldLabel>
								<FieldRow>
									<TextAreaInput
										aria-label={t('AI_Agents_instructions_label')}
										rows={4}
										style={{ wordBreak: 'normal', overflowWrap: 'break-word' }}
										value={instructions}
										onChange={(e) => onInstructionsChange(e.target.value)}
									/>
								</FieldRow>
							</Field>
							{editTarget ? (
								<Field>
									<FieldLabel>{t('AI_Agents_model_route_label')}</FieldLabel>
									<Text>{editTarget.modelRoute ?? t('None')}</Text>
								</Field>
							) : (
								<Field>
									<FieldLabel>{t('AI_Agents_model_route_label')}</FieldLabel>
									<FieldRow>
										<Select
											aria-label={t('AI_Agents_model_route_label')}
											value={selectedRoute}
											onChange={(value) => onRouteChange(String(value))}
											options={(activeEngine?.allowedRoutes ?? []).map((route) => [route, route])}
										/>
									</FieldRow>
								</Field>
							)}
							<AgentToolPicker targetAgent={formTarget} engine={activeEngine} selected={selectedTools} onChange={onToolsChange} />
							<Field>
								<FieldLabel>{t('AI_Agents_rooms_label')}</FieldLabel>
								<FieldHint>{t('AI_Agents_room_flags_checked_on_register')}</FieldHint>
								<Stack gap={8}>
									{roomOptions.length === 0 && hiddenRoomCount === 0 ? (
										<Text>{t('AI_Agents_no_eligible_rooms')}</Text>
									) : (
										roomOptions.map((room) => (
											<Stack key={room._id} direction='row' align='center' gap={8}>
												<CheckBox
													aria-label={`#${room.fname ?? room.name}`}
													checked={selectedRooms.includes(room._id)}
													onChange={() => onToggleRoom(room._id)}
												/>
												<Text is='span'>#{room.fname ?? room.name}</Text>
											</Stack>
										))
									)}
									{showHiddenRoomsNote && (
										<Text fontScale='c1' color='hint' data-testid='ai-agents-hidden-rooms-kept'>
											{getHiddenRoomsLabel(hiddenRoomCount, t)}
										</Text>
									)}
								</Stack>
							</Field>
							<ButtonGroup>
								<Button variant='primary' type='submit' disabled={!canSubmit}>
									{t(getSubmitLabelKey(mode))}
								</Button>
								{formTarget && (
									<Button variant='secondary' onClick={onCancel}>
										{t('Cancel')}
									</Button>
								)}
							</ButtonGroup>
						</>
					)}
				</FieldGroup>
			)}
		</Stack>
	);
};

export default AgentFormSection;
