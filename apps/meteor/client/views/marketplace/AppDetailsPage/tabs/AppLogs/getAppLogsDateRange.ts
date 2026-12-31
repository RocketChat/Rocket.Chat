import type { AppLogsFilterFormData } from './useAppLogsFilterForm';

export const getAppLogsDateRange = ({
	presetDateRange,
	startDate,
	startTime,
	endDate,
	endTime,
}: Pick<AppLogsFilterFormData, 'presetDateRange' | 'startDate' | 'startTime' | 'endDate' | 'endTime'>): {
	startDate?: string;
	endDate?: string;
} =>
	presetDateRange ?? {
		...(startDate && startTime && { startDate: new Date(`${startDate}T${startTime}`).toISOString() }),
		...(endDate && endTime && { endDate: new Date(`${endDate}T${endTime}`).toISOString() }),
	};
