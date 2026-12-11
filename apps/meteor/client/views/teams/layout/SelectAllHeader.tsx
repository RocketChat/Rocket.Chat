import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type SelectAllHeaderProps = {
	/** The checkbox that selects every row. */
	checkbox: ReactNode;
	children: ReactNode;
};

/**
 * A column header led by the checkbox that selects every row.
 */
const SelectAllHeader = ({ checkbox, children }: SelectAllHeaderProps) => (
	<Box display='flex' alignItems='center' gap='x8' marginInlineEnd='x8'>
		{checkbox}
		{children}
	</Box>
);

export default SelectAllHeader;
