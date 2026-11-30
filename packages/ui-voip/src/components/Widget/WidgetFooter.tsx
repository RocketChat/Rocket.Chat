import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type WidgetFooterProps = {
	children: ReactNode;
	/** A short notice centered below the footer's actions. */
	notice?: ReactNode;
};

const WidgetFooter = ({ children, notice }: WidgetFooterProps) => (
	<Box is='footer' padding={12} paddingBlockEnd={notice ? 8 : 12} backgroundColor='surface-light' marginBlockStart={4}>
		{children}
		{notice && (
			<Box display='flex' justifyContent='center' marginBlockStart={12}>
				{notice}
			</Box>
		)}
	</Box>
);

export default WidgetFooter;
