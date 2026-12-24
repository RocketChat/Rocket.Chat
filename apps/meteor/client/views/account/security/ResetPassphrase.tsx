import { Button, Text } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import { useProtectMatrixLogout } from '../../../hooks/useProtectMatrixLogout';
import { useResetE2EPasswordMutation } from '../../hooks/useResetE2EPasswordMutation';
import SecuritySection from './layout/SecuritySection';

export const ResetPassphrase = () => {
	const { t } = useTranslation();
	const resetE2EPassword = useResetE2EPasswordMutation();
	const reset = useProtectMatrixLogout(() => resetE2EPassword.mutate(), 'reset');
	return (
		<SecuritySection title={t('Reset_E2EE_password')} headingLevel='h4' fitContent>
			<Text is='p' fontScale='p1'>
				{t('Reset_E2EE_password_description')}
			</Text>
			<Button onPress={reset}>{t('Reset_E2EE_password')}</Button>
		</SecuritySection>
	);
};
