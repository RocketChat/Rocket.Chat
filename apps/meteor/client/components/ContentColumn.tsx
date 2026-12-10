import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ContentColumnProps = {
	/** `form` for forms and settings, `wide` for content such as an app's details, `reading` for long-form results and notices. */
	size?: 'form' | 'wide' | 'reading';
	/** Leaves 24px above and below, for content that sits right under the page header. */
	padded?: boolean;
	/** Takes the rest of the page's height, so a table inside scrolls and its pagination stays at the bottom. Needs a `PageContent` around it. */
	fill?: boolean;
	children: ReactNode;
};

const maxWidths = {
	form: 'x600',
	wide: 'x640',
	reading: 'x800',
} as const;

/**
 * The centred, width-capped column a page's or a tab's content sits in.
 */
const ContentColumn = ({ size = 'form', padded, fill, children }: ContentColumnProps) => (
	<Box
		width='full'
		maxWidth={maxWidths[size]}
		marginInline='auto'
		paddingBlock={padded ? 'x24' : undefined}
		display={fill ? 'flex' : undefined}
		flexDirection={fill ? 'column' : undefined}
		flexGrow={fill ? 1 : undefined}
		minHeight={fill ? 0 : undefined}
	>
		{children}
	</Box>
);

export default ContentColumn;
