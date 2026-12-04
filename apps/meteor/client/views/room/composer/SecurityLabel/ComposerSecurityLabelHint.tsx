import { Text } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

type ComposerSecurityLabelHintProps = {
	/** Whether the message quotes messages no label covers together, rather than missing a label */
	quoteConflict?: boolean;
};

/**
 * Tells a sender why their message cannot go yet: the room requires a security label and none is picked, or the
 * quoted messages have no label in common.
 */
const ComposerSecurityLabelHint = ({ quoteConflict }: ComposerSecurityLabelHintProps) => {
	const { t } = useTranslation();

	return (
		<Text is='span' role='status' fontScale='c1' color='danger'>
			{t(quoteConflict ? 'error-security-label-quote-not-allowed' : 'ABAC_Select_Label_To_Send')}
		</Text>
	);
};

export default ComposerSecurityLabelHint;
