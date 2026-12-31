import { Box } from '@rocket.chat/fuselage';
import type { AriaAttributes, ReactNode } from 'react';

export type CodeEditorSurfaceProps = {
	/** Draws the border in the error colour; the border is always reserved, so toggling it never moves the editor. */
	invalid?: boolean;
	children: ReactNode;
} & Pick<AriaAttributes, 'aria-label' | 'aria-describedby'>;

/**
 * The bordered area the code editor fills.
 */
const CodeEditorSurface = ({ invalid = false, children, ...props }: CodeEditorSurfaceProps) => (
	<Box
		display='flex'
		flexDirection='column'
		height='100%'
		role='code'
		borderWidth='medium'
		borderStyle='solid'
		borderRadius='medium'
		borderColor={invalid ? 'error' : 'transparent'}
		{...props}
	>
		{children}
	</Box>
);

export default CodeEditorSurface;
