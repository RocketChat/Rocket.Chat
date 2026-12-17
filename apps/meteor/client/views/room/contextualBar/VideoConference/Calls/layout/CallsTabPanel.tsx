import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type CallsTabPanelProps = {
	'id': string;
	'aria-labelledby': string;
	'children': ReactNode;
};

/** The selected tab's content in the calls panel, filling the height under the tabs so its footer stays at the bottom. */
const CallsTabPanel = ({ children, ...props }: CallsTabPanelProps) => (
	<Box role='tabpanel' display='flex' flexDirection='column' flexGrow={1} flexShrink={1} minHeight={0} {...props}>
		{children}
	</Box>
);

export default CallsTabPanel;
