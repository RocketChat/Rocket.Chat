import { Box, Stack } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type ChartBesideTableProps = {
	caption: ReactNode;
	chart: ReactNode;
	table: ReactNode;
	/** Whether the table goes under the chart, when the card is too narrow for both side by side. */
	stacked: boolean;
};

/**
 * A captioned chart with the table of the same data beside it, or under it when narrow.
 */
const ChartBesideTable = ({ caption, chart, table, stacked }: ChartBesideTableProps) => (
	<Box display='flex' flexDirection={stacked ? 'column' : 'row'}>
		<Box flexGrow={1} flexBasis={stacked ? undefined : '0'} minWidth={0}>
			<Stack gap='x8'>
				{caption}
				{chart}
			</Stack>
		</Box>
		<Box display='flex' height='x360' minWidth='50%' flexGrow={1} flexBasis={stacked ? undefined : '0'}>
			{table}
		</Box>
	</Box>
);

export default ChartBesideTable;
