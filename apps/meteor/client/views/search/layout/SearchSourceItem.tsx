import { Box } from '@rocket.chat/fuselage';
import type { ReactNode, Ref } from 'react';

export type SearchSourceItemProps = {
	/** Where the item leads; the whole item becomes a link to it. */
	href?: string;
	linkLabel: string;
	linkRef?: Ref<HTMLAnchorElement>;
	/** The message. */
	children: ReactNode;
};

/**
 * One message the search found, the whole of it a link to the message in its room.
 */
const SearchSourceItem = ({ href, linkLabel, linkRef, children }: SearchSourceItemProps) => (
	<Box is='article' role='listitem' position='relative' paddingBlockStart='x4' paddingBlockEnd='x4'>
		{children}
		{href && (
			<Box
				is='a'
				ref={linkRef}
				href={href}
				aria-label={linkLabel}
				position='absolute'
				insetBlockStart={0}
				insetBlockEnd={0}
				insetInlineStart={0}
				insetInlineEnd={0}
			/>
		)}
	</Box>
);

export default SearchSourceItem;
