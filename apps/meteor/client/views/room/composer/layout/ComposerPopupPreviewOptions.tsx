import { Box } from '@rocket.chat/fuselage';
import type { ComponentProps } from 'react';

export type ComposerPopupPreviewOptionsProps = Omit<ComponentProps<'div'>, 'color' | 'is'>;

/**
 * The previews a slash command offers, side by side at their own size and scrolling sideways.
 */
const ComposerPopupPreviewOptions = (props: ComposerPopupPreviewOptionsProps) => (
	<Box overflow='auto' padding='x8'>
		<Box display='flex' gap='x4' width='max-content' {...props} />
	</Box>
);

export default ComposerPopupPreviewOptions;
