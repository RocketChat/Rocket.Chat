import { Box, Skeleton } from '@rocket.chat/fuselage';

/**
 * A report card's chart and rows as placeholders, while its data loads.
 */
export const ReportCardLoadingState = () => (
	<Box display='flex' height='100%' width='100%' gap='x16'>
		<Box flexGrow={1} paddingBlock='x8'>
			<Skeleton variant='rect' height='100%' />
		</Box>
		<Box flexGrow={1}>
			<Skeleton height={28} />
			<Skeleton height={28} />
			<Skeleton height={28} />
			<Skeleton height={28} />
			<Skeleton height={28} />
		</Box>
	</Box>
);
