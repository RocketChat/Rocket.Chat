import { Box } from '@rocket.chat/fuselage';
import type { ReactNode } from 'react';

type SecurityLabelDetailsChipProps = {
	/** The classification's swatch, when the chip shows one */
	icon?: ReactNode;
	children: ReactNode;
};

/**
 * One part of a label in a read-only field: a classification with its swatch, or a category.
 */
const SecurityLabelDetailsChip = ({ icon, children }: SecurityLabelDetailsChipProps) => (
	<Box
		is='span'
		display='inline-flex'
		alignItems='center'
		columnGap='x4'
		paddingInline='x4'
		height='x20'
		borderRadius='medium'
		fontScale='p2m'
		color='default'
		style={{ backgroundColor: 'var(--rcx-color-button-background-secondary-default, #e4e7ea)' }}
	>
		{icon}
		{children}
	</Box>
);

export default SecurityLabelDetailsChip;
