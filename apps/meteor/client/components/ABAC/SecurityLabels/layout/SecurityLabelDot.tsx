import { Box } from '@rocket.chat/fuselage';

type SecurityLabelDotProps = {
	/** The classification's colour from the policy; absent while no label is picked */
	color?: string;
	size?: 'x12' | 'x16';
};

/**
 * The round swatch in front of a security label, in the colour of its classification.
 */
const SecurityLabelDot = ({ color, size = 'x12' }: SecurityLabelDotProps) => (
	<Box
		is='span'
		aria-hidden
		display='inline-block'
		flexShrink={0}
		size={size}
		borderRadius='full'
		style={{ backgroundColor: color ?? 'var(--rcx-color-font-annotation, #9ea2a8)' }}
	/>
);

export default SecurityLabelDot;
