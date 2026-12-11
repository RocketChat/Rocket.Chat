import type { IIntegrationHistory, Serialized } from '@rocket.chat/core-typings';
import { Skeleton, Accordion, Stack } from '@rocket.chat/fuselage';
import { GenericNoResults } from '@rocket.chat/ui-client';
import { useTranslation } from 'react-i18next';

import HistoryItem from './HistoryItem';
import ContentColumn from '../../../../../components/ContentColumn';

export type HistoryContentProps = { data: Serialized<IIntegrationHistory>[]; isLoading: boolean };

const HistoryContent = ({ data, isLoading }: HistoryContentProps) => {
	const { t } = useTranslation();

	if (isLoading) {
		return (
			<ContentColumn>
				<Stack gap={8}>
					{[0, 1, 2].map((group) => (
						<Stack key={group} gap={4}>
							<Skeleton />
							<Skeleton />
						</Stack>
					))}
				</Stack>
			</ContentColumn>
		);
	}

	if (data.length < 1) {
		return <GenericNoResults icon='history' title={t('Integration_Outgoing_WebHook_No_History')} />;
	}

	return (
		<ContentColumn>
			<Accordion key='content'>
				{data.map((current) => (
					<HistoryItem data={current} key={current._id} />
				))}
			</Accordion>
		</ContentColumn>
	);
};

export default HistoryContent;
