import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';
import { Children } from 'react';

export type CannedResponsesFilterBarProps = {
	children: ReactNode;
};

/**
 * The labelled search and filters above the canned responses table, sharing one row with their inputs aligned and wrapping onto more rows when they don't fit.
 */
const CannedResponsesFilterBar = ({ children }: CannedResponsesFilterBarProps) => (
	<Box marginBlock='x16' display='flex' flexDirection='row' flexWrap='wrap' gap='x8' paddingInlineEnd='x8'>
		{Children.map(children, (child) => (child === null ? null : <Box flexGrow={1}>{child}</Box>))}
	</Box>
);

export default CannedResponsesFilterBar;
