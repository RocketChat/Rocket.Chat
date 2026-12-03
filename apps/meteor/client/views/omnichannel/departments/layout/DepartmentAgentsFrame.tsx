import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type DepartmentAgentsFrameProps = {
	children: ReactNode;
};

/**
 * The fixed-height area of the department form that its list of agents fills.
 */
const DepartmentAgentsFrame = ({ children }: DepartmentAgentsFrameProps) => (
	<Box display='flex' flexDirection='column' height='50vh'>
		{children}
	</Box>
);

export default DepartmentAgentsFrame;
