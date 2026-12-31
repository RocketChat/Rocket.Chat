import { Box } from '@rocket.chat/fuselage';
import type { ReactNode, Ref } from 'react';

export type SidePanelBodyProps = {
	ref?: Ref<HTMLDivElement>;
	children: ReactNode;
};

/**
 * The side panel's list area, which takes the height under the header.
 */
const SidePanelBody = ({ ref, children }: SidePanelBodyProps) => (
	<Box height='full' ref={ref}>
		{children}
	</Box>
);

export default SidePanelBody;
