import { onMatrixIdentityAlert } from '@rocket.chat/e2ee-matrix/MatrixIdentityAlerts';
import { useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

const messages = {
	revoked: 'Federation_Matrix_Device_revoked',
	reset: 'Federation_Matrix_Own_identity_reset',
	changed: 'Federation_Matrix_Own_identity_changed',
} as const;

// Matrix access can change while a native room is open. Do not interrupt that conversation.
export const useMatrixIdentityAlert = () => {
	const dispatch = useToastMessageDispatch();
	const { t } = useTranslation();
	useEffect(
		() =>
			onMatrixIdentityAlert((reason) => {
				dispatch({
					type: 'error',
					message: t(messages[reason]),
				});
			}),
		[dispatch, t],
	);
};
