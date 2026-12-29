import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type SidePanelHeaderTitleGroupProps = {
	children: ReactNode;
};

/**
 * The start of the side panel's header: its title, after a back button on tablets; the title truncates.
 */
const SidePanelHeaderTitleGroup = ({ children }: SidePanelHeaderTitleGroupProps) => (
	<Box withTruncatedText display='flex' alignItems='center' gap='x8'>
		{children}
	</Box>
);

export default SidePanelHeaderTitleGroup;
