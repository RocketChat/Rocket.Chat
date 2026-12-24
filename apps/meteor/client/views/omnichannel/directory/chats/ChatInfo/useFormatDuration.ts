import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

export const useFormatDuration = () => {
	const { t } = useTranslation();

	return useCallback(
		(duration: number) => {
			const days = Math.floor(duration / 86400);
			const hours = Math.floor((duration % 86400) / 3600);
			const minutes = Math.floor(((duration % 86400) % 3600) / 60);
			const seconds = ((duration % 86400) % 3600) % 60;
			const parts: string[] = [];
			if (days > 0) {
				parts.push(t('Chat_duration_days', { count: days }));
			}
			if (hours > 0) {
				parts.push(t('Chat_duration_hours', { count: hours }));
			}
			if (minutes > 0) {
				parts.push(t('Chat_duration_minutes', { count: minutes }));
			}
			if (seconds > 0) {
				parts.push(t('Chat_duration_seconds', { count: seconds }));
			}
			return parts.join(', ');
		},
		[t],
	);
};
