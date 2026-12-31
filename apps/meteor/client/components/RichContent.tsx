import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type RichContentProps = {
	'role'?: string;
	'aria-label'?: string;
	'children'?: ReactNode;
	'dangerouslySetInnerHTML'?: { __html: string };
};

/**
 * A block of formatted text, its headings, paragraphs, lists, links and code set in the rich text styles.
 */
const RichContent = ({ children, ...props }: RichContentProps) => (
	<Box withRichContent wordBreak='break-word' {...props}>
		{children}
	</Box>
);

export default RichContent;
