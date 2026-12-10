import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type HomeSkeletonColumnsProps = {
	navigation: ReactNode;
	main: ReactNode;
};

/**
 * The placeholder of the signed-in screen while it loads: a narrow navigation column beside the main one.
 */
const HomeSkeletonColumns = ({ navigation, main }: HomeSkeletonColumnsProps) => (
	<Box display='flex' flexDirection='row' height='full'>
		<Box flexGrow={0.15}>{navigation}</Box>
		<Box flexGrow={0.85}>{main}</Box>
	</Box>
);

export default HomeSkeletonColumns;
