import { Button, ButtonGroup, Callout, Stack, Tag, Text, Tile } from '@rocket.chat/fuselage';
import type { AiAgentDetails, AiAgentSummary, AiEngineSeatCounts } from '@rocket.chat/rest-typings';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { describeEngineRefusalReason, formatActionErrorMessage } from './refusalMessages';

type AgentDetailsSectionProps = {
	agent: AiAgentDetails | undefined;
	summary: AiAgentSummary | undefined;
	engine: AiEngineSeatCounts | undefined;
	isPending: boolean;
	error: unknown;
	onEdit?: () => void;
	onClose: () => void;
};

const buildRoomNameMap = (engine: AiEngineSeatCounts | undefined, summary: AiAgentSummary | undefined): Map<string, string> => {
	const map = new Map<string, string>();
	for (const room of engine?.eligibleRooms ?? []) {
		map.set(room._id, `#${room.fname ?? room.name}`);
	}
	for (const room of summary?.roomOptions ?? []) {
		map.set(room._id, `#${room.fname ?? room.name}`);
	}
	return map;
};

const buildToolMap = (
	engine: AiEngineSeatCounts | undefined,
	summary: AiAgentSummary | undefined,
): Map<string, { name: string; withdrawn?: boolean }> => {
	const map = new Map<string, { name: string; withdrawn?: boolean }>();
	for (const tool of engine?.toolOptions ?? []) {
		map.set(tool.id, { name: tool.name, withdrawn: tool.withdrawn });
	}
	for (const tool of summary?.toolOptions ?? []) {
		map.set(tool.id, { name: tool.name, withdrawn: tool.withdrawn });
	}
	return map;
};

const formatRoomsList = (
	rooms: readonly string[],
	roomNameById: ReadonlyMap<string, string>,
	noneLabel: string,
	hiddenLabel: (count: number) => string,
): string => {
	if (rooms.length === 0) {
		return noneLabel;
	}
	const visibleNames: string[] = [];
	let hiddenCount = 0;
	for (const roomId of rooms) {
		const name = roomNameById.get(roomId);
		if (name) {
			visibleNames.push(name);
		} else {
			hiddenCount += 1;
		}
	}
	if (hiddenCount > 0) {
		visibleNames.push(hiddenLabel(hiddenCount));
	}
	return visibleNames.join(', ');
};

const AgentDetailsSection = ({ agent, summary, engine, isPending, error, onEdit, onClose }: AgentDetailsSectionProps): ReactElement => {
	const { t } = useTranslation();
	const headingName = agent?.name ?? summary?.name ?? agent?.seatId ?? summary?.seatId ?? '';
	const errorMessage = error ? formatActionErrorMessage(error) : null;
	const roomNameById = buildRoomNameMap(engine, summary);
	const toolById = buildToolMap(engine, summary);
	const statusReason =
		agent?.readinessReason && agent.readinessReason !== 'ready' ? describeEngineRefusalReason(agent.readinessReason) : null;
	const formatHiddenLabel = (count: number) =>
		count === 1 ? t('AI_Agents_hidden_room_kept_one') : t('AI_Agents_hidden_rooms_kept', { count });

	return (
		<Tile data-testid='ai-agent-details'>
			<Stack gap={12}>
				<Stack direction='row' justify='space-between' align='center' gap={12}>
					<Text is='h2' fontScale='h3'>
						{t('AI_Agents_details_heading', { name: headingName })}
					</Text>
					<ButtonGroup>
						{onEdit && (
							<Button size='small' onClick={onEdit}>
								{t('AI_Agents_edit_action')}
							</Button>
						)}
						<Button size='small' variant='secondary' onClick={onClose}>
							{t('Close')}
						</Button>
					</ButtonGroup>
				</Stack>

				{isPending && <Text>{t('Loading')}</Text>}

				{Boolean(error) && (
					<Callout type='danger' title={t('Error')}>
						{typeof errorMessage === 'string' ? errorMessage : t('AI_Agents_load_error')}
					</Callout>
				)}

				{!isPending && !error && agent && (
					<Stack gap={12}>
						<Stack gap={4}>
							<Text fontScale='p2m'>{t('AI_Agents_model_route_label')}</Text>
							<Text>{agent.modelRoute ?? t('None')}</Text>
						</Stack>

						<Stack gap={4}>
							<Text fontScale='p2m'>{t('AI_Agents_rooms_label')}</Text>
							<Text>{formatRoomsList(agent.rooms, roomNameById, t('None'), formatHiddenLabel)}</Text>
						</Stack>

						<Stack gap={4}>
							<Text fontScale='p2m'>{t('AI_Agents_tools_label')}</Text>
							{agent.tools.length === 0 ? (
								<Text>{t('None')}</Text>
							) : (
								<Stack direction='row' wrap gap={8}>
									{agent.tools.map((toolId) => {
										const tool = toolById.get(toolId);
										return (
											<Stack key={toolId} direction='row' align='center' gap={4}>
												<Tag>{tool?.name ?? toolId}</Tag>
												{tool?.withdrawn && <Tag variant='warning'>{t('AI_Agents_tool_withdrawn')}</Tag>}
											</Stack>
										);
									})}
								</Stack>
							)}
						</Stack>

						{statusReason && (
							<Stack gap={4}>
								<Text fontScale='p2m'>{t('Status')}</Text>
								<Text>{statusReason.summary}</Text>
								{statusReason.details && (
									<Text fontScale='c1' color='hint'>
										{statusReason.details}
									</Text>
								)}
							</Stack>
						)}

						<Stack gap={4}>
							<Text fontScale='p2m'>{t('AI_Agents_instructions_label')}</Text>
							<Text style={{ whiteSpace: 'pre-wrap', wordBreak: 'normal', overflowWrap: 'break-word' }}>
								{agent.instructions ?? t('AI_Agents_no_instructions')}
							</Text>
						</Stack>
					</Stack>
				)}
			</Stack>
		</Tile>
	);
};

export default AgentDetailsSection;
