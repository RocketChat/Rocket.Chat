import { css } from '@rocket.chat/css-in-js';
import { Box, Palette } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

const overflow = css`
	position: absolute;
	inset: 0;
	display: flex;
	align-items: center;
	justify-content: center;
	border: 0;
	color: ${Palette.text['font-pure-white']};
	background: ${Palette.surface['surface-overlay']};
	cursor: pointer;
`;

export type FileGroupTileOverflowProps = {
	count: number;
	onClick: () => void;
};

const FileGroupTileOverflow = ({ count, onClick }: FileGroupTileOverflowProps) => {
	const { t } = useTranslation();

	return (
		<Box is='button' type='button' className={overflow} fontScale='h2' aria-label={t('Show_more_files', { count })} onClick={onClick}>
			+{count}
		</Box>
	);
};

export default FileGroupTileOverflow;
