import { css } from '@rocket.chat/css-in-js';
import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

const colorEditorRow = css`
	& > .rcx-input-box[class][class] {
		flex-grow: 2;
	}
`;

type ColorEditorRowProps = {
	children: ReactNode;
};

/**
 * A color setting's value input beside its editor select; the value takes twice the room the select takes.
 */
const ColorEditorRow = ({ children }: ColorEditorRowProps) => (
	<Box display='flex' flexGrow={1} gap='x8' className={colorEditorRow}>
		{children}
	</Box>
);

export default ColorEditorRow;
