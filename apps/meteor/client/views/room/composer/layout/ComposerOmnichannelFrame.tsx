import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ComposerOmnichannelFrameProps = {
	callout: ReactNode;
	children: ReactNode;
};

/**
 * An omnichannel room's footer: the conversation's callout above the composer, or above the action that replaces it.
 */
const ComposerOmnichannelFrame = ({ callout, children }: ComposerOmnichannelFrameProps) => (
	<Box display='flex' flexDirection='column' gap='x16'>
		{callout}
		{/* Keeps the footer's own siblings in block flow, out of the gap. */}
		<div>{children}</div>
	</Box>
);

export default ComposerOmnichannelFrame;
