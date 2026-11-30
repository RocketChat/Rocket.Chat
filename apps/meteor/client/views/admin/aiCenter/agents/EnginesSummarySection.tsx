import { Callout, Stack, Table, TableBody, TableCell, TableHead, TableRow, Tag, Text } from '@rocket.chat/fuselage';
import type { AiEngineSeatCounts } from '@rocket.chat/rest-typings';
import { useFormatDateAndTime } from '@rocket.chat/ui-client';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

type EnginesSummarySectionProps = {
	engines: AiEngineSeatCounts[];
	isPending: boolean;
};

const EnginesSummarySection = ({ engines, isPending }: EnginesSummarySectionProps): ReactElement => {
	const { t } = useTranslation();
	const formatDateAndTime = useFormatDateAndTime();

	if (isPending) {
		return <Text>{t('Loading')}</Text>;
	}

	if (engines.length === 0) {
		return (
			<Callout type='info' title={t('AI_Agents_no_engines_title')}>
				{t('AI_Agents_no_engines_description')}
			</Callout>
		);
	}

	return (
		<Table fixed columns={['auto', '130px', '130px', '130px', '280px']}>
			<TableHead>
				<TableRow>
					<TableCell>{t('Name')}</TableCell>
					<TableCell>{t('AI_Agents_seats_available')}</TableCell>
					<TableCell>{t('AI_Agents_seats_claimed')}</TableCell>
					<TableCell>{t('AI_Agents_seats_retired')}</TableCell>
					<TableCell>{t('AI_Agents_last_report')}</TableCell>
				</TableRow>
			</TableHead>
			<TableBody>
				{engines.map((engine) => (
					<TableRow key={engine.engineId}>
						<TableCell truncate color='default' strong title={engine.engineName}>
							{engine.engineName}
						</TableCell>
						<TableCell>
							{engine.available} / {engine.registered}
						</TableCell>
						<TableCell>{engine.claimed}</TableCell>
						<TableCell>{engine.retired}</TableCell>
						<TableCell>
							<Stack direction='row' wrap gap={8} align='center'>
								<Text is='span'>{engine.lastReportAt ? formatDateAndTime(engine.lastReportAt) : t('AI_Agents_no_report')}</Text>
								{engine.reportStale && <Tag variant='warning'>{t('AI_Agents_report_stale')}</Tag>}
								{engine.disagreed > 0 && <Tag variant='danger'>{t('AI_Agents_engine_disagrees')}</Tag>}
							</Stack>
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
};

export default EnginesSummarySection;
