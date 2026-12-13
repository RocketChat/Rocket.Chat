import type { IIntegrationHistory, Serialized } from '@rocket.chat/core-typings';
import { Skeleton, Accordion, Stack } from '@rocket.chat/fuselage';

import HistoryItem from './HistoryItem';
import ContentColumn from '../../../../../components/ContentColumn';

export type HistoryContentProps = { data: Serialized<IIntegrationHistory>[]; isLoading: boolean };

const HistoryContent = ({ data, isLoading }: HistoryContentProps) => {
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
