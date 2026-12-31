import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type PageNoticeProps = {
	/** Usually a `Callout`. */
	children: ReactNode;
};

/**
 * A notice at the top of a page's content, such as a callout between the page's tabs and the active tab.
 */
const PageNotice = ({ children }: PageNoticeProps) => <Box paddingBlockStart='x16'>{children}</Box>;

export default PageNotice;
