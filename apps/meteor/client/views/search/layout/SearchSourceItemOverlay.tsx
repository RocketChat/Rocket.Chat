import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type SearchSourceItemOverlayProps = {
	onClick: () => void;
	children: ReactNode;
};

/**
 * Content of a found message that sits above the link covering the item, so it keeps its own title on hover.
 */
const SearchSourceItemOverlay = ({ onClick, children }: SearchSourceItemOverlayProps) => (
	<Box position='relative' zIndex={1} onClick={onClick}>
		{children}
	</Box>
);

export default SearchSourceItemOverlay;
