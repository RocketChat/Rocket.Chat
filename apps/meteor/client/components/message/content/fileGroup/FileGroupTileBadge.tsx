import { css } from '@rocket.chat/css-in-js';
import { Box, Icon, Palette } from '@rocket.chat/fuselage';

const badge = css`
	display: flex;
	align-items: center;
	gap: 2px;
	padding: 0 4px;
	border-radius: 4px;
	color: ${Palette.text['font-default']};
	background: ${Palette.surface['surface-light']};
	pointer-events: auto;
`;

export type FileGroupTileBadgeProps = {
	icon: 'info' | 'emoji';
	label: string;
	count?: number;
};

const FileGroupTileBadge = ({ icon, label, count }: FileGroupTileBadgeProps) => (
	<Box className={badge} fontScale='c1' role='img' aria-label={label} title={label}>
		<Icon name={icon} size='x16' aria-hidden='true' />
		{count}
	</Box>
);

export default FileGroupTileBadge;
