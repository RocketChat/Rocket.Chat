import { css } from '@rocket.chat/css-in-js';
import { Box, Palette } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

const assetSettingControl = css`
	display: flex;
	align-items: center;

	& .preview {
		overflow: hidden;
		width: 100px;
		height: 40px;
		margin-right: 0.75rem;
		border-width: 1px;
		border-color: ${Palette.stroke['stroke-light']};
		border-radius: 4px;
		background-repeat: no-repeat;
		background-position: center center;
		background-size: contain;

		&.no-file {
			display: flex;
			align-items: center;
			justify-content: center;
		}
	}
`;

type AssetSettingControlProps = {
	'preview': ReactNode;
	'children': ReactNode;
	'aria-labelledby': string;
};

/**
 * An asset setting's control: the asset preview, then the actions on it.
 */
const AssetSettingControl = ({ preview, children, 'aria-labelledby': ariaLabelledBy }: AssetSettingControlProps) => (
	<Box role='group' aria-labelledby={ariaLabelledBy} className={assetSettingControl}>
		{preview}
		<div className='action'>{children}</div>
	</Box>
);

export default AssetSettingControl;
