import { Box } from '@rocket.chat/fuselage';

type SecurityLabelDotProps = {
	/** The classification's colour from the policy; absent while no label is picked */
	color?: string;
};

/**
 * The round swatch in front of a security label, in the colour of its classification.
 */
const SecurityLabelDot = ({ color }: SecurityLabelDotProps) => (
	<Box
		is='span'
		aria-hidden
		display='inline-block'
		flexShrink={0}
		size='x12'
		borderRadius='full'
		backgroundColor={color ? undefined : 'disabled'}
		style={color ? { backgroundColor: color } : undefined}
	/>
);

export default SecurityLabelDot;
