import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type SecurityLabelButtonContentProps = {
	children: ReactNode;
};

/**
 * Lays the swatch and the marking of a label button side by side.
 */
const SecurityLabelButtonContent = ({ children }: SecurityLabelButtonContentProps) => (
	<Box is='span' display='flex' alignItems='center' columnGap='x4'>
		{children}
	</Box>
);

export default SecurityLabelButtonContent;
