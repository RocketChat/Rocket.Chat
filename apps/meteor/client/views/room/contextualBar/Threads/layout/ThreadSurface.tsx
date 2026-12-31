import { Box } from '@rocket.chat/fuselage';
import { useMediaQuery } from '@rocket.chat/fuselage-hooks';
import type { ReactNode } from 'react';

export type ThreadSurfaceProps = {
	/** The thread is laid over the room, wider than the contextual bar. */
	expanded?: boolean;
	children: ReactNode;
};

/**
 * The contextual bar's surface for the thread view, which lays itself over the room instead of sitting in a
 * `Contextualbar`.
 */
const ThreadSurface = ({ expanded, children }: ThreadSurfaceProps) => {
	const isMediumViewport = useMediaQuery('(min-width: 780px) and (max-width: 1135px)');

	return (
		<Box
			backgroundColor='room'
			borderInlineStartWidth='default'
			borderInlineStartColor='extra-light'
			color='default'
			display='flex'
			flexDirection='column'
			flexShrink={0}
			width='100%'
			maxWidth={expanded ? (isMediumViewport ? 'calc(100% - var(--sidebar-width))' : 855) : undefined}
			height='full'
			position='absolute'
			insetInlineEnd='none'
			insetBlock={0}
			zIndex={100}
			overflow='hidden'
		>
			{children}
		</Box>
	);
};

export default ThreadSurface;
