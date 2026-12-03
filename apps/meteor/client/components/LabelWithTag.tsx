import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type LabelWithTagProps = {
	children: ReactNode;
};

/**
 * A label's text, of a field or an option, followed by the tags that qualify it, such as Premium or No permission.
 */
const LabelWithTag = ({ children }: LabelWithTagProps) => (
	<Box is='span' display='flex' gap='x4' paddingInlineEnd='x4'>
		{children}
	</Box>
);

export default LabelWithTag;
