import { Icon, Tag } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

/**
 * Tells the user the call's media travels encrypted.
 */
const EncryptedCallTag = () => {
	const { t } = useTranslation();

	return <Tag icon={<Icon name='key' size='x12' />}>{t('Encrypted')}</Tag>;
};

export default EncryptedCallTag;
