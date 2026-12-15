import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type TableIconLabelProps = {
	icon: ReactNode;
	children: ReactNode;
};

/**
 * A table cell's value led by an icon, such as a chat's source or status.
 */
const TableIconLabel = ({ icon, children }: TableIconLabelProps) => (
	<Box display='flex' alignItems='center' gap='x8' withTruncatedText>
		{icon}
		<Box is='span' withTruncatedText>
			{children}
		</Box>
	</Box>
);

export default TableIconLabel;
