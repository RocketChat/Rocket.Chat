import { css } from '@rocket.chat/css-in-js';
import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

const badges = css`
	position: absolute;
	inset-block-end: 4px;
	inset-inline-start: 4px;
	display: flex;
	gap: 4px;
	pointer-events: none;
`;

export type FileGroupTileBadgesProps = {
	children?: ReactNode;
};

const FileGroupTileBadges = ({ children }: FileGroupTileBadgesProps) => <Box className={badges}>{children}</Box>;

export default FileGroupTileBadges;
