import { Button } from '@rocket.chat/fuselage';

import SecurityLabelButtonContent from './layout/SecurityLabelButtonContent';
import SecurityLabelDot from './layout/SecurityLabelDot';

type SecurityLabelButtonProps = {
	/** The label's short marking, or what to show while none is picked */
	text: string;
	color?: string;
	label: string;
	disabled?: boolean;
	onClick: () => void;
};

/**
 * The composer's security label: a dot in the classification's colour and the short marking, which opens the picker.
 */
const SecurityLabelButton = ({ text, color, label, disabled, onClick }: SecurityLabelButtonProps) => (
	<Button size='small' variant='secondary' aria-label={label} title={label} disabled={disabled} onClick={onClick}>
		<SecurityLabelButtonContent>
			<SecurityLabelDot color={color} />
			{text}
		</SecurityLabelButtonContent>
	</Button>
);

export default SecurityLabelButton;
