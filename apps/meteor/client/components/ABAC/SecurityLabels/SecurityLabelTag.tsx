import { Tag } from '@rocket.chat/fuselage';

import SecurityLabelDot from './layout/SecurityLabelDot';

type SecurityLabelTagProps = {
	/** The label's marking, or what a message without a label shows */
	text: string;
	/** The classification's colour; absent on a message without a label, which shows no swatch */
	color?: string;
	/** What a screen reader announces when the tag opens the label's details */
	label?: string;
	/** Opens the label's details; absent when there are none to show */
	onClick?: () => void;
};

/**
 * A message's security label: a dot in the classification's colour and the marking, shown before the message.
 */
const SecurityLabelTag = ({ text, color, label, onClick }: SecurityLabelTagProps) =>
	onClick ? (
		<Tag
			icon={color ? <SecurityLabelDot color={color} /> : undefined}
			role='button'
			tabIndex={0}
			aria-label={label}
			title={label}
			onClick={onClick}
		>
			{text}
		</Tag>
	) : (
		<Tag icon={color ? <SecurityLabelDot color={color} /> : undefined}>{text}</Tag>
	);

export default SecurityLabelTag;
