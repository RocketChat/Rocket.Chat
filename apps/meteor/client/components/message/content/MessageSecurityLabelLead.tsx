import type { IMessage } from '@rocket.chat/core-typings';

import MessageSecurityLabel from './MessageSecurityLabel';
import { useMessageSecurityLabelShown } from './useMessageSecurityLabelShown';
import { SecurityLabelLead } from '../../ABAC/SecurityLabels';

type MessageSecurityLabelLeadProps = {
	message: Pick<IMessage, 'securityLabel' | 'securityLabelMeta' | 'u' | 'md' | 'blocks'>;
	/** Whether this is the label on a line of its own, shown only for a message with no text to lead */
	alone?: boolean;
};

/**
 * The security label at the start of a message, where messages show one.
 */
const MessageSecurityLabelLead = ({ message, alone = false }: MessageSecurityLabelLeadProps) => {
	const shown = useMessageSecurityLabelShown(message);
	const hasText = !message.blocks?.length && Boolean(message.md?.length);
	if (!shown || (alone && hasText)) {
		return null;
	}
	return (
		<SecurityLabelLead alone={alone}>
			<MessageSecurityLabel message={message} />
		</SecurityLabelLead>
	);
};

export default MessageSecurityLabelLead;
