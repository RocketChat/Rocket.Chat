import { Box, Stack } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type LocalSearchIndexStatusPanelProps = {
	children: ReactNode;
};

/** The notes about the local search index, above the local search results. */
const LocalSearchIndexStatusPanel = ({ children }: LocalSearchIndexStatusPanelProps) => (
	<Box paddingInline='x16' paddingBlockStart='x12'>
		<Stack gap='x8'>{children}</Stack>
	</Box>
);

export default LocalSearchIndexStatusPanel;
