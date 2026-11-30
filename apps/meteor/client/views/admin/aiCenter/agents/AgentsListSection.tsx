import { Button, ButtonGroup, Stack, Table, TableBody, TableCell, TableHead, TableRow, Tag, Text } from '@rocket.chat/fuselage';
import type { AiAgentReadinessState, AiAgentSummary } from '@rocket.chat/rest-typings';
import { useFormatDateAndTime } from '@rocket.chat/ui-client';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { describeEngineRefusalReason } from './refusalMessages';

const readinessTagVariant = (readiness: AiAgentReadinessState): 'primary' | 'secondary' | 'warning' | 'danger' | undefined => {
	switch (readiness) {
		case 'ready':
			return 'primary';
		case 'engine ready, app not proved':
		case 'published, waiting for engine':
			return 'warning';
		case 'incomplete':
		case 'retired':
		case 'bot-invalid':
		case 'room-invalid':
			return 'danger';
		case 'disabled':
		default:
			return undefined;
	}
};

const READINESS_LABEL_KEY: Record<
	AiAgentReadinessState,
	| 'AI_Agents_status_ready'
	| 'AI_Agents_status_waiting_for_engine'
	| 'AI_Agents_status_awaiting_app'
	| 'AI_Agents_status_turned_off'
	| 'AI_Agents_status_incomplete'
	| 'AI_Agents_status_retired'
	| 'AI_Agents_status_bot_invalid'
	| 'AI_Agents_status_room_invalid'
> = {
	'ready': 'AI_Agents_status_ready',
	'published, waiting for engine': 'AI_Agents_status_waiting_for_engine',
	'engine ready, app not proved': 'AI_Agents_status_awaiting_app',
	'disabled': 'AI_Agents_status_turned_off',
	'incomplete': 'AI_Agents_status_incomplete',
	'retired': 'AI_Agents_status_retired',
	'bot-invalid': 'AI_Agents_status_bot_invalid',
	'room-invalid': 'AI_Agents_status_room_invalid',
};

const shouldShowReasonLine = (agent: AiAgentSummary): boolean => {
	if (!agent.readinessReason || agent.readinessReason === 'ready') {
		return false;
	}
	if (
		agent.readiness === 'disabled' &&
		(agent.readinessReason === 'record-disabled' || agent.readinessReason === 'awaiting-engine-confirmation')
	) {
		return false;
	}
	return true;
};

type AgentsListSectionProps = {
	agents: AiAgentSummary[];
	isMutatingStatus: boolean;
	onView: (agent: AiAgentSummary) => void;
	onEdit: (agent: AiAgentSummary) => void;
	onRetry: (agent: AiAgentSummary) => void;
	onEnable: (agentId: string, expectedVersion: number) => void;
	onDisable: (agentId: string) => void;
};

const AgentsListSection = ({
	agents,
	isMutatingStatus,
	onView,
	onEdit,
	onRetry,
	onEnable,
	onDisable,
}: AgentsListSectionProps): ReactElement => {
	const { t } = useTranslation();
	const formatDateAndTime = useFormatDateAndTime();

	if (agents.length === 0) {
		return <Text>{t('AI_Agents_empty_list')}</Text>;
	}

	return (
		<Table fixed columns={['180px', '140px', 'auto', '240px', '220px']}>
			<TableHead>
				<TableRow>
					<TableCell>{t('Name')}</TableCell>
					<TableCell>{t('AI_Agents_seat_column')}</TableCell>
					<TableCell>{t('Status')}</TableCell>
					<TableCell>{t('AI_Agents_last_report')}</TableCell>
					<TableCell>{t('Actions')}</TableCell>
				</TableRow>
			</TableHead>
			<TableBody>
				{agents.map((agent) => {
					const reason = shouldShowReasonLine(agent) && agent.readinessReason ? describeEngineRefusalReason(agent.readinessReason) : null;
					const displayName = agent.name ?? agent.seatId;
					const seatLabel = `${agent.seatId} (${agent.seatState})`;
					const formattedReportAt = agent.lastReportAt ? formatDateAndTime(agent.lastReportAt) : t('AI_Agents_no_report');
					return (
						<TableRow key={agent._id}>
							<TableCell truncate color='default' strong title={displayName}>
								{displayName}
							</TableCell>
							<TableCell truncate title={seatLabel}>
								{seatLabel}
							</TableCell>
							<TableCell>
								<Stack gap={4}>
									<Stack direction='row' wrap gap={8} align='center'>
										{agent.readiness === 'disabled' ? (
											<>
												<Tag>{t('AI_Agents_status_turned_off')}</Tag>
												{agent.engineConfirmed ? (
													<Tag>{t('AI_Agents_disable_confirmed')}</Tag>
												) : (
													<Tag variant='warning'>{t('AI_Agents_disable_pending_engine')}</Tag>
												)}
											</>
										) : (
											<Tag variant={readinessTagVariant(agent.readiness)}>{t(READINESS_LABEL_KEY[agent.readiness])}</Tag>
										)}
										{agent.disagreement && <Tag variant='danger'>{t('AI_Agents_engine_disagrees')}</Tag>}
									</Stack>
									{reason && (
										<Stack gap={2}>
											<Text fontScale='c1' color='hint'>
												{reason.summary}
											</Text>
											{reason.details && (
												<Text fontScale='c1' color='hint'>
													{reason.details}
												</Text>
											)}
										</Stack>
									)}
								</Stack>
							</TableCell>
							<TableCell truncate title={formattedReportAt}>
								{formattedReportAt}
							</TableCell>
							<TableCell>
								<ButtonGroup>
									<Button size='small' variant='secondary' onClick={() => onView(agent)}>
										{t('AI_Agents_view_action')}
									</Button>
									{agent.headVersion !== undefined && agent.seatState === 'claimed' && (
										<Button size='small' onClick={() => onEdit(agent)}>
											{t('AI_Agents_edit_action')}
										</Button>
									)}
									{agent.readiness === 'incomplete' && agent.seatState === 'claimed' && (
										<Button size='small' onClick={() => onRetry(agent)}>
											{t('AI_Agents_retry_action')}
										</Button>
									)}
									{agent.headVersion !== undefined && agent.status === 'disabled' && agent.seatState !== 'retired' && (
										<Button
											size='small'
											variant='primary'
											disabled={isMutatingStatus}
											onClick={() => onEnable(agent._id, agent.headVersion as number)}
										>
											{t('AI_Agents_turn_on_action')}
										</Button>
									)}
									{agent.status === 'published' && agent.seatState !== 'retired' && (
										<Button size='small' variant='secondary' disabled={isMutatingStatus} onClick={() => onDisable(agent._id)}>
											{t('AI_Agents_turn_off_action')}
										</Button>
									)}
								</ButtonGroup>
							</TableCell>
						</TableRow>
					);
				})}
			</TableBody>
		</Table>
	);
};

export default AgentsListSection;
