import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type CodeEditorFrameProps = {
	/** Fills the main content area, with the label above the editor. */
	fullScreen?: boolean;
	/** Shown above the editor in full screen only; the inline editor sits under its field label. */
	label?: ReactNode;
	/** The editor surface and its error. */
	children: ReactNode;
	/** The buttons under the editor. */
	actions: ReactNode;
};

/**
 * A code setting's editor with its buttons under it, inline in the form or filling the main content area.
 */
const CodeEditorFrame = ({ fullScreen = false, label, children, actions }: CodeEditorFrameProps) => {
	if (fullScreen) {
		return (
			<Box
				className='code-mirror-box code-mirror-box-fullscreen'
				color='default'
				backgroundColor='light'
				position='absolute'
				zIndex={100}
				display='flex'
				flexDirection='column'
				width='100%'
				height='100%'
				padding='x40'
			>
				<Box fontScale='p1' marginBlockEnd='x4'>
					{label}
				</Box>
				{children}
				<Box marginBlockStart='x8'>{actions}</Box>
			</Box>
		);
	}

	return (
		<Box className='code-mirror-box'>
			{children}
			<Box marginBlockStart='x8'>{actions}</Box>
		</Box>
	);
};

export default CodeEditorFrame;
