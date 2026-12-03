import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ReportReasonEntryProps = {
	/** Which report this is, as a `Tag`. */
	label: ReactNode;
	/** Who filed it and when. */
	meta: ReactNode;
	/** What the reporter wrote. */
	children: ReactNode;
};

/**
 * One report: its number, what the reporter wrote, and who filed it and when.
 */
const ReportReasonEntry = ({ label, meta, children }: ReportReasonEntryProps) => (
	<Box display='flex' flexDirection='column' alignItems='flex-start' gap='x4'>
		{label}
		<Box wordBreak='break-word' fontSize='p2b'>
			{children}
		</Box>
		<div>{meta}</div>
	</Box>
);

export default ReportReasonEntry;
