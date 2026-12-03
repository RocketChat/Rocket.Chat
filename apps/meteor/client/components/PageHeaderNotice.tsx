import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type PageHeaderNoticeProps = {
	/** Usually a `Callout`. */
	children: ReactNode;
};

/**
 * A notice about the whole page, between its header and its tabs.
 */
const PageHeaderNotice = ({ children }: PageHeaderNoticeProps) => (
	<Box paddingInline='x24' paddingBlockEnd='x16'>
		{children}
	</Box>
);

export default PageHeaderNotice;
