import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type SecurityLabelDetailsValueProps = {
	children: ReactNode;
};

/**
 * Shows the parts of a label a field holds as a read-only input: a row of chips that wraps.
 */
const SecurityLabelDetailsValue = ({ children }: SecurityLabelDetailsValueProps) => (
	<Box
		display='flex'
		flexWrap='wrap'
		alignItems='center'
		columnGap='x4'
		rowGap='x4'
		paddingInline='x16'
		paddingBlock='x10'
		borderWidth='default'
		borderColor='stroke-light'
		borderRadius='medium'
		backgroundColor='surface-disabled'
		width='full'
	>
		{children}
	</Box>
);

export default SecurityLabelDetailsValue;
