import { Box, Scrollable } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type UsageDataPreviewProps = {
	children: ReactNode;
};

/**
 * The shaded, scrollable area showing the collected usage data.
 */
const UsageDataPreview = ({ children }: UsageDataPreviewProps) => (
	<Scrollable vertical>
		<Box marginBlockEnd='x8' padding='x8' backgroundColor='neutral' borderRadius='medium' height='100%'>
			{children}
		</Box>
	</Scrollable>
);

export default UsageDataPreview;
