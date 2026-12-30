import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

export type ClassificationBannerBarProps = {
	'aria-label': string;
	'backgroundColor': string;
	'color': string;
	'uppercase'?: boolean;
	'monospace'?: boolean;
	'children': ReactNode;
};

/**
 * A thin full-width bar in the colors an administrator chose for the room's classification.
 */
const ClassificationBannerBar = ({ backgroundColor, color, uppercase, monospace, children, ...props }: ClassificationBannerBarProps) => (
	<Box
		role='region'
		aria-live='polite'
		{...props}
		{...(monospace && { fontFamily: 'mono' })}
		backgroundColor={backgroundColor}
		color={color}
		textTransform={uppercase ? 'uppercase' : 'none'}
		fontScale='c2'
		height='x20'
		display='flex'
		alignItems='center'
		justifyContent='center'
	>
		{children}
	</Box>
);

export default ClassificationBannerBar;
