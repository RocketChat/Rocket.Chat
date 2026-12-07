import { Box } from '@rocket.chat/fuselage';
import type { ReactElement, ReactNode } from 'react';

export type WidgetFooterProps = {
	children: ReactNode;
	/** A short notice centered below the footer's actions. */
	notice?: ReactElement;
};

const WidgetFooter = ({ children, notice }: WidgetFooterProps) => (
	<Box is='footer' padding='x12' paddingBlockEnd={notice ? 'x8' : 'x12'} backgroundColor='surface-light' marginBlockStart='x4'>
		{children}
		{notice && (
			<Box display='flex' justifyContent='center' marginBlockStart='x12'>
				{notice}
			</Box>
		)}
	</Box>
);

export default WidgetFooter;
