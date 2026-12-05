import { Box, Skeleton, Stack } from '@rocket.chat/fuselage';

/**
 * Placeholder lines shown while a short form loads.
 */
export const FormSkeleton = () => (
	<Box width='full' paddingBlock='x24'>
		<Stack gap='x8'>
			<Skeleton />
			<Skeleton />
		</Stack>
	</Box>
);
