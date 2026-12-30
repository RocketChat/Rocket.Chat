import { Box } from '@rocket.chat/fuselage';
import { CustomScrollbars } from '@rocket.chat/ui-client';
import type { ReactNode } from 'react';

export type ComposerPopupListProps = {
	children: ReactNode;
};

/**
 * The options of a composer popup, scrolling once they pass its maximum height.
 */
const ComposerPopupList = ({ children }: ComposerPopupListProps) => (
	<CustomScrollbars>
		<Box paddingBlock='x8' maxHeight='x320'>
			{children}
		</Box>
	</CustomScrollbars>
);

export default ComposerPopupList;
