import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type ColorEditorRowProps = {
	/** The color or expression input. */
	value: ReactNode;
	/** The select that switches between the editors. */
	editor: ReactNode;
};

/**
 * A color setting's value input beside its editor select; the value takes twice the room the select takes.
 */
const ColorEditorRow = ({ value, editor }: ColorEditorRowProps) => (
	<Box display='flex' flexGrow={1} gap='x8'>
		<Box display='flex' flexGrow={2}>
			{value}
		</Box>
		<Box display='flex' flexGrow={1}>
			{editor}
		</Box>
	</Box>
);

export default ColorEditorRow;
