import { css } from '@rocket.chat/css-in-js';
import { Box, Icon, Palette } from '@rocket.chat/fuselage';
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
	/** The asset's file; without one, an upload placeholder takes its place. */
	'previewUrl'?: string;
	'previewLabel': string;
	'children': ReactNode;
	'aria-labelledby': string;
};

/**
 * An asset setting's control: the asset's thumbnail, then the actions on it.
 */
const AssetSettingControl = ({ previewUrl, previewLabel, children, 'aria-labelledby': ariaLabelledBy }: AssetSettingControlProps) => (
	<Box role='group' aria-labelledby={ariaLabelledBy} className={assetSettingControl}>
		{previewUrl ? (
			<div className='preview' style={{ backgroundImage: `url(${previewUrl})` }} role='img' aria-label={previewLabel} />
		) : (
			<div className='preview no-file background-transparent-light secondary-font-color'>
				<Icon size='x16' name='upload' />
			</div>
		)}
		<div className='action'>{children}</div>
	</Box>
);

export default AssetSettingControl;
