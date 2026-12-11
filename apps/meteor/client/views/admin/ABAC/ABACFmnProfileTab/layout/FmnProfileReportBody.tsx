import { Box, Stack } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

import ContentColumn from '../../../../../components/ContentColumn';

type FmnProfileReportBodyProps = {
	children: ReactNode;
};

/**
 * The scrolling body of the FMN profile tab: its blocks one under the other in a centred column.
 */
const FmnProfileReportBody = ({ children }: FmnProfileReportBodyProps) => (
	<Box overflow='auto' paddingBlock='x24'>
		<ContentColumn size='wide'>
			<Stack gap='x16'>{children}</Stack>
		</ContentColumn>
	</Box>
);

export default FmnProfileReportBody;
