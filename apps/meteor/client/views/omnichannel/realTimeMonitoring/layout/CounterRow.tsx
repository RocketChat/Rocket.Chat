import { Box, Divider } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';
import { Fragment } from 'react';
import flattenChildren from 'react-keyed-flatten-children';

export type CounterRowProps = {
	children?: ReactNode[];
	/** Whether the row is one of several stacked as one block, without block padding of its own. */
	grouped?: boolean;
};

/**
 * Counters side by side, divided by vertical rules.
 */
const CounterRow = ({ children, grouped = false }: CounterRowProps) => (
	<Box
		paddingBlock={grouped ? 'none' : 'x24'}
		paddingInline='x20'
		display='flex'
		flexDirection='row'
		justifyContent='space-around'
		alignItems='center'
		flexGrow={1}
	>
		{children &&
			flattenChildren(children).reduce(
				(acc: ReactNode[], child, i) =>
					children.length - 1 !== i
						? [...acc, <Fragment key={i}>{child}</Fragment>, <Divider key={(i + 1) * children.length} vertical stretch flush />]
						: [...acc, child],
				[],
			)}
	</Box>
);

export default CounterRow;
