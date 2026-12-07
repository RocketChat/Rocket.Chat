import { css } from '@rocket.chat/css-in-js';
import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

const clampStyle = css`
	display: -webkit-box;
	overflow: hidden;
	-webkit-line-clamp: 5;
	-webkit-box-orient: vertical;
`;

type SettingsGroupCardDescriptionProps = {
	id: string;
	children: ReactNode;
};

/**
 * A settings group card's description, cut to five lines.
 */
const SettingsGroupCardDescription = ({ id, children }: SettingsGroupCardDescriptionProps) => (
	<Box className={clampStyle} id={id}>
		{children}
	</Box>
);

export default SettingsGroupCardDescription;
