import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type SidePanelHeaderSwitchProps = {
	/** The id of the switch the label names. */
	htmlFor: string;
	label: ReactNode;
	/** The switch. */
	children: ReactNode;
};

/**
 * A labelled switch at the end of the side panel's header.
 */
const SidePanelHeaderSwitch = ({ htmlFor, label, children }: SidePanelHeaderSwitchProps) => (
	<Box display='flex' alignItems='center'>
		<Box htmlFor={htmlFor} is='label' fontScale='c1' marginInlineEnd='x8'>
			{label}
		</Box>
		{children}
	</Box>
);

export default SidePanelHeaderSwitch;
