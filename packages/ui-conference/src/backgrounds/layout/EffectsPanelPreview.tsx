import { Box, Stack } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type EffectsPanelPreviewProps = { children: ReactNode };

/** The top of the backgrounds panel, kept in view while the effects under it scroll. */
const EffectsPanelPreview = ({ children }: EffectsPanelPreviewProps) => (
	<Box flexShrink={0} paddingInline='x24' paddingBlock='x16'>
		<Stack gap='x16'>{children}</Stack>
	</Box>
);

export default EffectsPanelPreview;
