import { Box, Icon, Stack } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type AssetSettingControlProps = {
	/** The asset's file; without one, an upload placeholder takes its place. */
	'previewUrl'?: string;
	'previewLabel': string;
	'children': ReactNode;
	'aria-labelledby': string;
};

const thumbnailFrame = {
	width: 'x100',
	height: 'x40',
	borderWidth: 'default',
	borderStyle: 'solid',
	borderColor: 'stroke-light',
	borderRadius: 'medium',
	overflow: 'hidden',
} as const;

/**
 * An asset setting's control: the asset's thumbnail, then the actions on it.
 */
const AssetSettingControl = ({ previewUrl, previewLabel, children, 'aria-labelledby': ariaLabelledBy }: AssetSettingControlProps) => (
	<Stack direction='row' align='center' gap='x12' role='group' aria-labelledby={ariaLabelledBy}>
		{previewUrl ? (
			<Box
				{...thumbnailFrame}
				role='img'
				aria-label={previewLabel}
				style={{
					backgroundImage: `url(${previewUrl})`,
					backgroundRepeat: 'no-repeat',
					backgroundPosition: 'center',
					backgroundSize: 'contain',
				}}
			/>
		) : (
			<Box {...thumbnailFrame} display='flex' alignItems='center' justifyContent='center'>
				<Icon size='x16' name='upload' color='annotation' />
			</Box>
		)}
		{children}
	</Stack>
);

export default AssetSettingControl;
