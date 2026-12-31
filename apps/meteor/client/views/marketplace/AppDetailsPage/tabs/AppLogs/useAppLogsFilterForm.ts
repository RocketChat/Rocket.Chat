import { useForm, useFormContext } from 'react-hook-form';

export type AppLogsFilterFormData = {
	startDate?: string;
	endDate?: string;
	startTime?: string;
	endTime?: string;
	presetDateRange?: { startDate: string; endDate: string } | null;
	instance?: string;
	severity?: 'all' | '0' | '1' | '2';
	event?: string;
	timeFilter?: string;
	lastCustomRange?: {
		startDate: string;
		startTime: string;
		endDate: string;
		endTime: string;
	};
};

export const useAppLogsFilterForm = () =>
	useForm<AppLogsFilterFormData>({
		defaultValues: {
			severity: 'all',
			instance: 'all',
			timeFilter: 'all',
			event: 'all',
			startDate: '',
			endDate: '',
			startTime: '',
			endTime: '',
			presetDateRange: null,
		},
	});

export const useAppLogsFilterFormContext = () => useFormContext<AppLogsFilterFormData>();
