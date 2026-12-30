import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import type { TFunction } from 'i18next';

export const deviceLabel = ({ deviceId, displayName, status }: MatrixDeviceList['devices'][number], current: boolean, t: TFunction) => {
	const suffix = `${t('Device_ID')} …${deviceId.slice(-4)}`;
	const currentName = t('Federation_Matrix_Current_device');
	if (displayName) return { name: displayName, hint: current ? `${currentName} · ${suffix}` : suffix };
	if (current) return { name: currentName, hint: suffix };
	return {
		name: status === 'pending' ? t('Federation_Matrix_New_browser') : t('Federation_Matrix_Other_browser'),
		hint: suffix,
	};
};
