import { Box, Button, ButtonGroup, Callout, Tag, Tile } from '@rocket.chat/fuselage';
import type { AiAgentDetails, AiAgentSummary, AiEngineSeatCounts } from '@rocket.chat/rest-typings';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { formatActionErrorMessage, formatEngineRefusalReason } from './refusalMessages';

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

const formatRoomsList = (rooms: readonly string[], roomNameById: ReadonlyMap<string, string>, noneLabel: string): string =>
	rooms.length === 0 ? noneLabel : rooms.map((roomId) => roomNameById.get(roomId) ?? roomId).join(', ');

const AgentDetailsSection = ({ agent, summary, engine, isPending, error, onEdit, onClose }: AgentDetailsSectionProps): ReactElement => {
	const { t } = useTranslation();
	const headingName = agent?.name ?? summary?.name ?? agent?.seatId ?? summary?.seatId ?? '';
	const errorMessage = error ? formatActionErrorMessage(error) : null;
	const roomNameById = buildRoomNameMap(engine, summary);
	const toolById = buildToolMap(engine, summary);
	const statusReason =
		agent?.readinessReason && agent.readinessReason !== 'ready' ? formatEngineRefusalReason(agent.readinessReason) : null;

	return (
		<Tile data-testid='ai-agent-details'>
			<Box display='flex' justifyContent='space-between' alignItems='center' marginBlockEnd={12}>
				<Box is='h2' fontScale='h3'>
					{t('AI_Agents_details_heading', { name: headingName })}
				</Box>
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
			</Box>

			{isPending && <Box>{t('Loading')}</Box>}

			{Boolean(error) && (
				<Callout type='danger' title={t('Error')}>
					{typeof errorMessage === 'string' ? errorMessage : t('AI_Agents_load_error')}
				</Callout>
			)}

			{!isPending && !error && agent && (
				<Box display='flex' flexDirection='column' gap={12}>
					<Box>
						<Box fontScale='p2m'>{t('AI_Agents_model_route_label')}</Box>
						<Box>{agent.modelRoute ?? t('None')}</Box>
					</Box>

					<Box>
						<Box fontScale='p2m'>{t('AI_Agents_rooms_label')}</Box>
						<Box>{formatRoomsList(agent.rooms, roomNameById, t('None'))}</Box>
					</Box>

					<Box>
						<Box fontScale='p2m'>{t('AI_Agents_tools_label')}</Box>
						{agent.tools.length === 0 ? (
							<Box>{t('None')}</Box>
						) : (
							<Box display='flex' flexWrap='wrap' gap={8} paddingBlockStart={4}>
								{agent.tools.map((toolId) => {
									const tool = toolById.get(toolId);
									return (
										<Box key={toolId} display='inline-flex' alignItems='center' gap={4}>
											<Tag>{tool?.name ?? toolId}</Tag>
											{tool?.withdrawn && <Tag variant='warning'>{t('AI_Agents_tool_withdrawn')}</Tag>}
										</Box>
									);
								})}
							</Box>
						)}
					</Box>

					{statusReason && (
						<Box>
							<Box fontScale='p2m'>{t('Status')}</Box>
							<Box>{statusReason}</Box>
						</Box>
					)}

					<Box>
						<Box fontScale='p2m'>{t('AI_Agents_instructions_label')}</Box>
						<Box style={{ whiteSpace: 'pre-wrap' }}>{agent.instructions ?? t('AI_Agents_no_instructions')}</Box>
					</Box>
				</Box>
			)}
		</Tile>
	);
};

export default AgentDetailsSection;
