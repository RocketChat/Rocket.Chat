import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type UsageDataReportProps = {
	children: ReactNode;
};

/**
 * The analytics tab's column: the notices and briefing at the top, then the collected data filling the rest.
 */
const UsageDataReport = ({ children }: UsageDataReportProps) => (
	<Box display='flex' flexDirection='column' gap='x16' overflow='hidden' height='100%'>
		{children}
	</Box>
);

export default UsageDataReport;
