import { Text } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

/**
 * Tells a sender why their message cannot go yet: the room requires a security label and none is picked.
 */
const ComposerSecurityLabelHint = () => {
	const { t } = useTranslation();

	return (
		<Text is='span' role='status' fontScale='c1' color='danger'>
			{t('ABAC_Select_Label_To_Send')}
		</Text>
	);
};

export default ComposerSecurityLabelHint;
