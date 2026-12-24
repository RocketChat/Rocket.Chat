import { Select, type SelectOption } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import type { Key } from 'react';
import { useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { getPresetRange, type DateRangePreset } from './dateRangePresets';

export type { DateRangePreset };

export type DateRangePickerProps = {
	onChange(range: { start: string; end: string }): void;
	defaultSelectedKey?: DateRangePreset;
	value?: DateRangePreset | null;
	onPresetChange?(preset: DateRangePreset): void;
};

const DateRangePicker = ({ onChange, defaultSelectedKey = 'alldates', value, onPresetChange }: DateRangePickerProps) => {
	const { t } = useTranslation();

	const handleRange = useStableCallback((range: { start: string; end: string }) => {
		onChange(range);
	});

	const timeOptions = useMemo<SelectOption[]>(() => {
		return [
			['today', t('Today')],
			['yesterday', t('Yesterday')],
			['thisWeek', t('This_week')],
			['previousWeek', t('Previous_week')],
			['thisMonth', t('This_month')],
			['alldates', t('All')],
		].map(([value, label]) => [value, label] as SelectOption);
	}, [t]);

	const handleOptionClick = useStableCallback((action: Key) => {
		switch (action) {
			case 'today':
			case 'yesterday':
			case 'thisWeek':
			case 'previousWeek':
			case 'thisMonth':
			case 'alldates':
				handleRange(getPresetRange(action));
				break;
			default:
				return;
		}
		onPresetChange?.(action);
	});

	useEffect(() => {
		handleOptionClick(defaultSelectedKey);
	}, [defaultSelectedKey, handleOptionClick]);

	return (
		<Select
			aria-label={t('Select_period')}
			placeholder={t('Custom')}
			defaultSelectedKey={defaultSelectedKey}
			value={value}
			options={timeOptions}
			onChange={handleOptionClick}
		/>
	);
};

export default DateRangePicker;
