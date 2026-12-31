import { useAtLeastOnePermission, useEndpoint, useToastMessageDispatch } from '@rocket.chat/ui-contexts';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

const MANAGE_BUSINESS_HOURS_PERMISSIONS = ['edit-privileged-setting', 'manage-livechat-managers'];

export const useToggleBusinessHours = () => {
	const { t } = useTranslation();
	const dispatchToastMessage = useToastMessageDispatch();
	const canToggleBusinessHours = useAtLeastOnePermission(MANAGE_BUSINESS_HOURS_PERMISSIONS);
	const setBusinessHoursStatus = useEndpoint('POST', '/v1/livechat/business-hours.status');

	const mutation = useMutation({
		mutationFn: (enabled: boolean) => setBusinessHoursStatus({ enabled }),
		onSuccess: (_data, enabled) => {
			dispatchToastMessage({
				type: 'success',
				message: enabled ? t('Business_hours_enabled_successfully') : t('Business_hours_disabled_successfully'),
			});
		},
		onError: (error) => {
			dispatchToastMessage({ type: 'error', message: error });
		},
	});

	return {
		canToggleBusinessHours,
		setBusinessHoursEnabled: mutation.mutate,
		isPending: mutation.isPending,
	};
};
