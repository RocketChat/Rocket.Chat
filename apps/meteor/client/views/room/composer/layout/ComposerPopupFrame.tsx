import { Box, PopoverSurface } from '@rocket.chat/fuselage';
import type { ReactNode, Ref } from 'react';

export type ComposerPopupFrameProps = {
	surfaceRef?: Ref<HTMLElement>;
	children: ReactNode;
};

/**
 * The raised surface a composer popup opens on, above the message box, shrinking to the room's free height.
 */
const ComposerPopupFrame = ({ surfaceRef, children }: ComposerPopupFrameProps) => (
	<Box display='flex' flexDirection='column' minHeight={0} marginBlockEnd='x8' position='relative'>
		<PopoverSurface elevation='1' flush ref={surfaceRef}>
			{children}
		</PopoverSurface>
	</Box>
);

export default ComposerPopupFrame;
