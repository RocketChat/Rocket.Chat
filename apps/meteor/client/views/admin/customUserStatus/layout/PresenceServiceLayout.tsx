import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type PresenceServiceLayoutProps = {
	/** The service switch, the connection count and any notice about the service. */
	status: ReactNode;
	/** Paragraphs about the plan's connection cap, kept at the bottom of the panel. */
	plan: ReactNode;
};

/**
 * The presence service panel: the service's status at the top and what the plan allows at the bottom.
 */
const PresenceServiceLayout = ({ status, plan }: PresenceServiceLayoutProps) => (
	<>
		<Box display='flex' flexDirection='column' gap='x16' paddingBlock='x16' flexGrow={1}>
			{status}
		</Box>
		<Box display='flex' flexDirection='column' gap='x16' paddingBlock='x24'>
			{plan}
		</Box>
	</>
);

export default PresenceServiceLayout;
