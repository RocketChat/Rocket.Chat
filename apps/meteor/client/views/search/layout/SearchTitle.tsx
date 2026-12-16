import { Box, Icon } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type SearchTitleProps = {
	children: ReactNode;
};

/**
 * The search page's heading, after the search icon; it truncates on one line.
 */
const SearchTitle = ({ children }: SearchTitleProps) => (
	<Box is='h1' display='flex' alignItems='center' fontScale='p1' gap='x8' minWidth={0}>
		<Icon name='search-sparkle' size='x20' />
		<Box is='span' fontWeight={400} withTruncatedText>
			{children}
		</Box>
	</Box>
);

export default SearchTitle;
