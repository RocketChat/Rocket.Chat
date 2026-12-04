import { Icon, Tag } from '@rocket.chat/fuselage';

import SecurityLabelDot from './layout/SecurityLabelDot';

type SecurityLabelChipProps = {
	/** The label's short marking, or what to show while none is picked */
	text: string;
	color?: string;
};

/**
 * A security label as the composer shows it: a dot in the classification's colour and the short marking.
 */
const SecurityLabelChip = ({ text, color }: SecurityLabelChipProps) => (
	<Tag icon={<SecurityLabelDot color={color} />}>
		{text}
		<Icon name='chevron-down' size='x12' />
	</Tag>
);

export default SecurityLabelChip;
