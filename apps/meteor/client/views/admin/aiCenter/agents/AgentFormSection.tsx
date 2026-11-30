import {
	Box,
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
}: AgentFormSectionProps): ReactElement => {
	const { t } = useTranslation();
	const mode = getFormMode(editTarget, retryTarget);
	const formTarget = editTarget ?? retryTarget;
	const editErrorMessage = editInfoError ? formatActionErrorMessage(editInfoError) : null;
	const blockedReason = activeEngine?.capacity.createBlockedReason;
	const createBlockedCopy = getCreateBlockedCopy(mode, blockedReason);
	const formHeading = getFormHeading(editTarget, retryTarget, t);

	return (
		<Box is='form' onSubmit={onSubmit}>
			<Box is='h2' fontScale='h3' marginBlockEnd={12}>
				{formHeading}
			</Box>
			{activeEngine?.reportStale && (
				<Box marginBlockEnd={12} id='ai-agents-create-blocked'>
					<Callout type='warning' title={t('AI_Agents_report_stale_title')}>
						{t('AI_Agents_report_stale_description')}
					</Callout>
				</Box>
			)}
			{createBlockedCopy && (
				<Box marginBlockEnd={12} id='ai-agents-create-blocked'>
					<Callout type='warning' title={t(createBlockedCopy.titleKey)}>
						{t(createBlockedCopy.descriptionKey)}
					</Callout>
				</Box>
			)}
			{editTarget && isEditInfoPending && <Box marginBlockEnd={12}>{t('Loading')}</Box>}
			{editTarget && Boolean(editInfoError) && (
				<Box marginBlockEnd={12}>
					<Callout type='danger' title={t('Error')}>
						{typeof editErrorMessage === 'string' ? editErrorMessage : t('AI_Agents_load_error')}
					</Callout>
				</Box>
			)}
			<FieldGroup>
				{mode === 'create' && engines.length > 0 && (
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
							value={instructions}
							onChange={(e) => onInstructionsChange(e.target.value)}
						/>
					</FieldRow>
				</Field>
				{editTarget ? (
					<Field>
						<FieldLabel>{t('AI_Agents_model_route_label')}</FieldLabel>
						<Box>{editTarget.modelRoute ?? t('None')}</Box>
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
					<Box display='flex' flexDirection='column' gap={8} paddingBlockStart={8}>
						{roomOptions.length === 0 && hiddenRoomCount === 0 ? (
							<Box>{t('AI_Agents_no_eligible_rooms')}</Box>
						) : (
							roomOptions.map((room) => (
								<Box key={room._id} display='flex' alignItems='center' gap={8}>
									<CheckBox
										aria-label={`#${room.fname ?? room.name}`}
										checked={selectedRooms.includes(room._id)}
										onChange={() => onToggleRoom(room._id)}
									/>
									<span>#{room.fname ?? room.name}</span>
								</Box>
							))
						)}
						{editTarget && hiddenRoomCount > 0 && (
							<Box fontScale='c1' color='hint' data-testid='ai-agents-hidden-rooms-kept'>
								{getHiddenRoomsLabel(hiddenRoomCount, t)}
							</Box>
						)}
					</Box>
				</Field>
				<ButtonGroup>
					<Button
						variant='primary'
						type='submit'
						disabled={!canSubmit}
						aria-describedby={mode === 'create' && blockedReason ? 'ai-agents-create-blocked' : undefined}
					>
						{t(getSubmitLabelKey(mode))}
					</Button>
					{formTarget && (
						<Button variant='secondary' onClick={onCancel}>
							{t('Cancel')}
						</Button>
					)}
				</ButtonGroup>
			</FieldGroup>
		</Box>
	);
};

export default AgentFormSection;
