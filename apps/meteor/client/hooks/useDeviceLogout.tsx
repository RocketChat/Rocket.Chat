import { GenericModal } from '@rocket.chat/ui-client';
import {
	useConnectionSessionId,
	useSetModal,
	useToastMessageDispatch,
	useRoute,
	useRouteParameter,
	useEndpoint,
	UserContext,
} from '@rocket.chat/ui-contexts';
import { useProtectMatrixLogout } from '@rocket.chat/ui-e2ee/logout/useProtectMatrixLogout';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { useCallback, useContext } from 'react';
import { useTranslation } from 'react-i18next';

import { deviceManagementQueryKeys } from '../lib/queryKeys';

export const useDeviceLogout = (
	sessionId: string,
	endpoint: '/v1/sessions/logout' | '/v1/sessions/logout.me',
	isCurrentSession?: boolean,
): (() => void) => {
	const { t } = useTranslation();
	const setModal = useSetModal();
	const dispatchToastMessage = useToastMessageDispatch();
	const deviceManagementRouter = useRoute('device-management');
	const routeId = useRouteParameter('id');
	const { logout } = useContext(UserContext);

	const queryClient = useQueryClient();
	const logoutEndpoint = useEndpoint('POST', endpoint);

	const handleCloseContextualBar = useCallback(() => deviceManagementRouter.push({}), [deviceManagementRouter]);
	const isContextualBarOpen = routeId === sessionId;

	const { mutate: logoutDevice } = useMutation({
		mutationFn: logoutEndpoint,
		onSuccess: () => {
			if (isCurrentSession) return;

			queryClient.invalidateQueries({ queryKey: deviceManagementQueryKeys.all });
			if (isContextualBarOpen) {
				handleCloseContextualBar();
			}
			dispatchToastMessage({ type: 'success', message: t('Device_Logged_Out') });
		},
		onError: (error) => {
			if (isCurrentSession) return;
			dispatchToastMessage({ type: 'error', message: error });
		},
		onSettled: () => {
			setModal(null);

			if (isCurrentSession) {
				logout();
			}
		},
		throwOnError: false,
	});

	const connection = useConnectionSessionId();
	const endsThisLogin = isCurrentSession ?? sessionId === connection;
	const handleLogoutDevice = useProtectMatrixLogout(() => logoutDevice({ sessionId }), endsThisLogin ? 'logout' : 'other-session');

	return useCallback(() => {
		const closeModal = () => setModal(null);

		setModal(
			<GenericModal
				title={t('Logout_Device')}
				variant='danger'
				confirmText={t('Logout_Device')}
				cancelText={t('Cancel')}
				onConfirm={handleLogoutDevice}
				onCancel={closeModal}
				onClose={closeModal}
			>
				{t('Device_Logout_Text')}
			</GenericModal>,
		);
	}, [setModal, t, handleLogoutDevice]);
};
