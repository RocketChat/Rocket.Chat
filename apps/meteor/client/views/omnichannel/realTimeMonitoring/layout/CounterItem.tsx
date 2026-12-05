import { Box, Text } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type CounterItemProps = {
	title: ReactNode;
	count: string | number;
	/** Whether the counter sits in a grouped `CounterRow`, where every counter takes an equal width. */
	grouped?: boolean;
};

/**
 * One counter: its uppercase title above its value.
 */
const CounterItem = ({ title = '', count = '-', grouped = false }: CounterItemProps) => (
	<Box
		display='flex'
		flexDirection='column'
		justifyContent='space-between'
		alignItems='center'
		flexGrow={1}
		flexBasis={grouped ? '100%' : undefined}
		paddingBlock={grouped ? 'x8' : undefined}
	>
		<Box fontScale='h4' textTransform='uppercase' color='hint' textAlign='center' paddingInline='x8'>
			{title}
		</Box>
		<Text fontScale='h2'>{count}</Text>
	</Box>
);

export default CounterItem;
