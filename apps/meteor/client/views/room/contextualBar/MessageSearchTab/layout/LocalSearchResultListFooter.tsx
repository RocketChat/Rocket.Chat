import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type LocalSearchResultListFooterProps = {
	children: ReactNode;
};

/** The row under the local search list, outside the list so the keyboard reaches it with Tab. */
const LocalSearchResultListFooter = ({ children }: LocalSearchResultListFooterProps) => (
	<Box display='flex' justifyContent='center' paddingBlock='x8' flexShrink={0}>
		{children}
	</Box>
);

export default LocalSearchResultListFooter;
