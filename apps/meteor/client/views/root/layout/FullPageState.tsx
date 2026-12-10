import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type FullPageStateProps = {
	children: ReactNode;
};

/**
 * A `States` block that takes the whole window, on the surface colour, for when nothing else of the app can render.
 */
const FullPageState = ({ children }: FullPageStateProps) => (
	<Box display='flex' justifyContent='center' height='full' backgroundColor='surface'>
		{children}
	</Box>
);

export default FullPageState;
