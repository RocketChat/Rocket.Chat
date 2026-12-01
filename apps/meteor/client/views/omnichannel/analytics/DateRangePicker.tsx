import { Box, InputBox, Field, FieldLabel, FieldRow } from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import { GenericMenu } from '@rocket.chat/ui-client';
import { endOfMonth } from 'date-fns/endOfMonth';
import { format } from 'date-fns/format';
import { startOfMonth } from 'date-fns/startOfMonth';
import { subDays } from 'date-fns/subDays';
import { subMonths } from 'date-fns/subMonths';
import type { ComponentProps, ChangeEvent } from 'react';
import { useId, useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

export type DateRangePickerProps = Omit<ComponentProps<typeof Box>, 'onChange'> & {
	onChange(range: { start: string; end: string }): void;
};

const formatToDateInput = (date: Date) => format(date, 'yyyy-MM-dd');

const getTodayDate = () => formatToDateInput(new Date());

const getMonthRange = (monthsToSubtractFromToday: number) => {
	const now = new Date();
	const startDate = monthsToSubtractFromToday === 0 ? startOfMonth(now) : startOfMonth(subMonths(now, monthsToSubtractFromToday));
	const endDate = monthsToSubtractFromToday === 0 ? now : endOfMonth(subMonths(now, monthsToSubtractFromToday));
	return {
		start: formatToDateInput(startDate),
		end: formatToDateInput(endDate),
	};
};

const getWeekRange = (daysToSubtractFromStart: number, daysToSubtractFromEnd: number) => {
	const now = new Date();
	return {
		start: formatToDateInput(subDays(now, daysToSubtractFromStart)),
		end: formatToDateInput(subDays(now, daysToSubtractFromEnd)),
	};
};

const DateRangePicker = ({ onChange = () => undefined, ...props }: DateRangePickerProps) => {
	const { t } = useTranslation();
	const startField = useId();
	const endField = useId();
	const todayDate = useMemo(() => getTodayDate(), []);
	const [range, setRange] = useState({ start: todayDate, end: todayDate });

	const { start, end } = range;

	const handleStart = useStableCallback(({ currentTarget }: ChangeEvent<HTMLInputElement>) => {
		const rangeObj = {
			start: currentTarget.value,
			end: range.end,
		};
		setRange(rangeObj);
		onChange(rangeObj);
	});

	const handleEnd = useStableCallback(({ currentTarget }: ChangeEvent<HTMLInputElement>) => {
		const rangeObj = {
			end: currentTarget.value,
			start: range.start,
		};
		setRange(rangeObj);
		onChange(rangeObj);
	});

	const handleRange = useStableCallback((range: { start: string; end: string }) => {
		setRange(range);
		onChange(range);
	});

	useEffect(() => {
		handleRange({
			start: todayDate,
			end: todayDate,
		});
	}, [handleRange, todayDate]);

	const options = useMemo(
		() => [
			{
				id: 'today',
				icon: 'history' as const,
				content: t('Today'),
				onClick: () => {
					handleRange(getWeekRange(0, 0));
				},
			},
			{
				id: 'yesterday',
				icon: 'history' as const,
				content: t('Yesterday'),
				onClick: () => {
					handleRange(getWeekRange(1, 1));
				},
			},
			{
				id: 'thisWeek',
				icon: 'history' as const,
				content: t('This_week'),
				onClick: () => {
					handleRange(getWeekRange(7, 0));
				},
			},
			{
				id: 'previousWeek',
				icon: 'history' as const,
				content: t('Previous_week'),
				onClick: () => {
					handleRange(getWeekRange(14, 7));
				},
			},
			{
				id: 'thisMonth',
				icon: 'history' as const,
				content: t('This_month'),
				onClick: () => {
					handleRange(getMonthRange(0));
				},
			},
			{
				id: 'lastMonth',
				icon: 'history' as const,
				content: t('Previous_month'),
				onClick: () => {
					handleRange(getMonthRange(1));
				},
			},
		],
		[handleRange, t],
	);

	return (
		<Box {...props}>
			<Box height='full' display='flex' flexDirection='row' gap={8}>
				<Box flexGrow={1} width='full'>
					<Field>
						<FieldLabel htmlFor={startField}>{t('Start')}</FieldLabel>
						<FieldRow>
							<InputBox id={startField} type='date' onChange={handleStart} max={todayDate} value={start} />
						</FieldRow>
					</Field>
				</Box>
				<Box flexGrow={1} width='full'>
					<Field>
						<FieldLabel htmlFor={endField}>{t('End')}</FieldLabel>
						<FieldRow>
							<InputBox id={endField} type='date' onChange={handleEnd} min={start} max={todayDate} value={end} />
							<Box marginInlineStart={8}>
								<GenericMenu title={t('Date_range_presets')} items={options} size='small' />
							</Box>
						</FieldRow>
					</Field>
				</Box>
			</Box>
		</Box>
	);
};

export default DateRangePicker;
