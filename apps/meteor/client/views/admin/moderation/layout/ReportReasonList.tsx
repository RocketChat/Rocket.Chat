import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ReportReasonListProps = {
	id?: string;
	/** One `ReportReasonEntry` per report. */
	children: ReactNode;
};

/**
 * The reports filed against a message or a user, one under another.
 */
const ReportReasonList = ({ id, children }: ReportReasonListProps) => (
	<Box id={id} display='flex' flexDirection='column' gap='x16'>
		{children}
	</Box>
);

export default ReportReasonList;
