import { Stack } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type FmnProfileDeviationListProps = {
	'aria-labelledby'?: string;
	'children': ReactNode;
};

/**
 * The deviations of the FMN profile, read as one list.
 */
const FmnProfileDeviationList = ({ 'aria-labelledby': labelledBy, children }: FmnProfileDeviationListProps) => (
	<Stack is='ul' gap='x12' aria-labelledby={labelledBy}>
		{children}
	</Stack>
);

export default FmnProfileDeviationList;
