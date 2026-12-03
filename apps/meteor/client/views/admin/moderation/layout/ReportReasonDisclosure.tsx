import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ReportReasonDisclosureProps = {
	/** The button that shows or hides the reports, at its own width. */
	button: ReactNode;
	/** The reports, while they are shown. */
	children?: ReactNode;
};

/**
 * The reports of a message behind a button, under it once shown.
 */
const ReportReasonDisclosure = ({ button, children }: ReportReasonDisclosureProps) => (
	<Box display='flex' flexDirection='column' alignItems='flex-start' gap='x8'>
		{button}
		{children}
	</Box>
);

export default ReportReasonDisclosure;
