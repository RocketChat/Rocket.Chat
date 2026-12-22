import { Box, Icon } from '@rocket.chat/fuselage';
import type { ComponentProps, ReactNode } from 'react';

export type FilePreviewLabelProps = {
	icon: ComponentProps<typeof Icon>['name'];
	/** The text after the icon, such as a `Text` in a larger font scale. */
	children: ReactNode;
};

/**
 * Shown in place of a preview: an icon followed by what the file is, or why it can't be shown.
 */
const FilePreviewLabel = ({ icon, children }: FilePreviewLabelProps) => (
	<Box display='flex' alignItems='center' width='full' gap='x4'>
		<Icon name={icon} size='x24' />
		{children}
	</Box>
);

export default FilePreviewLabel;
