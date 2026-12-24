import { Button, ButtonGroup, Callout } from '@rocket.chat/fuselage';
import { useLogout } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { useProtectMatrixLogout } from '../../../hooks/useProtectMatrixLogout';

export type MatrixResetNoticeProps = { reason?: 'identity-reset' | 'local-keys-missing' };

const MatrixResetNotice = ({ reason = 'identity-reset' }: MatrixResetNoticeProps) => {
	const { t } = useTranslation();
	const logout = useProtectMatrixLogout(useLogout());
	const missing = reason === 'local-keys-missing';
	return (
		<Callout type='danger' data-testid={missing ? 'matrix-local-keys-missing' : 'matrix-device-revoked'}>
			{missing ? t('Federation_Matrix_Local_keys_missing') : t('Federation_Matrix_Own_identity_reset')}
			<ButtonGroup>
				<Button onPress={logout}>{t('Federation_Matrix_Sign_out_to_verify')}</Button>
			</ButtonGroup>
		</Callout>
	);
};

export default MatrixResetNotice;
