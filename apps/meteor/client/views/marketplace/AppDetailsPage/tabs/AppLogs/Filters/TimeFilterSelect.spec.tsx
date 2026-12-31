import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps, ReactElement } from 'react';
import { FormProvider } from 'react-hook-form';

import { getAppLogsDateRange } from '../getAppLogsDateRange';
import type { AppLogsFilterFormData } from '../useAppLogsFilterForm';
import { useAppLogsFilterForm } from '../useAppLogsFilterForm';
import DateTimeFilter from './DateTimeFilter';
import type { DateTimeModalProps } from './DateTimeModal';
import { TimeFilterSelect } from './TimeFilterSelect';

jest.mock('@rocket.chat/fuselage', () => ({
	Select: ({ value, onChange, options }: { value: string; onChange: (value: string) => void; options: [string, string][] }) => (
		<select aria-label='Time' value={value} onChange={(event) => onChange(event.target.value)}>
			{options.map(([option, label]) => (
				<option key={option} value={option}>
					{label}
				</option>
			))}
		</select>
	),
	Stack: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
	InputBox: (props: ComponentProps<'input'>) => <input {...props} />,
}));

const mockSetModal = jest.fn<void, [ReactElement<DateTimeModalProps> | null]>();

jest.mock('@rocket.chat/ui-contexts', () => ({ useSetModal: () => mockSetModal }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('./DateTimeModal', () => ({ DateTimeModal: () => null }));

const renderFilter = () => {
	const onRead = jest.fn<void, [AppLogsFilterFormData]>();
	const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

	const Form = () => {
		const methods = useAppLogsFilterForm();
		const clearPreset = () => methods.setValue('presetDateRange', null);

		return (
			<FormProvider {...methods}>
				<TimeFilterSelect />
				<DateTimeFilter type='start' control={methods.control} onChange={clearPreset} />
				<DateTimeFilter type='end' control={methods.control} onChange={clearPreset} />
				<button onClick={() => onRead(methods.getValues())}>Read filters</button>
				<button onClick={() => methods.reset()}>Clear filters</button>
			</FormProvider>
		);
	};

	render(<Form />);

	return {
		user,
		selectPreset: (value: string) => user.selectOptions(screen.getByRole('combobox', { name: 'Time' }), value),
		readFilters: async () => {
			await user.click(screen.getByRole('button', { name: 'Read filters' }));
			return onRead.mock.lastCall?.[0] ?? {};
		},
	};
};

beforeEach(() => {
	jest.useFakeTimers();
	jest.setSystemTime(new Date('2026-07-01T12:05:45.789Z'));
});

afterEach(() => {
	jest.useRealTimers();
	mockSetModal.mockClear();
});

it('preserves the exact Last 5 minutes bounds while displaying whole minutes', async () => {
	const { selectPreset, readFilters } = renderFilter();
	await selectPreset('last5Minutes');

	expect(await readFilters()).toMatchObject({
		startDate: '2026-07-01',
		startTime: '12:00',
		endDate: '2026-07-01',
		endTime: '12:05',
		presetDateRange: {
			startDate: '2026-07-01T12:00:45.789Z',
			endDate: '2026-07-01T12:05:45.789Z',
		},
	});

	const { startDate = '', endDate = '' } = getAppLogsDateRange(await readFilters());
	const timestamps = [
		'2026-07-01T12:00:45.788Z',
		'2026-07-01T12:00:45.789Z',
		'2026-07-01T12:05:35.000Z',
		'2026-07-01T12:05:45.789Z',
		'2026-07-01T12:05:45.790Z',
	];

	expect(timestamps.filter((timestamp) => timestamp >= startDate && timestamp <= endDate)).toEqual(timestamps.slice(1, -1));
});

it.each([
	['last15Minutes', '2026-07-01T11:50:45.789Z', '2026-07-01T12:05:45.789Z'],
	['last30Minutes', '2026-07-01T11:35:45.789Z', '2026-07-01T12:05:45.789Z'],
	['last1Hour', '2026-07-01T11:05:45.789Z', '2026-07-01T12:05:45.789Z'],
	['today', '2026-07-01T00:00:00.000Z', '2026-07-01T23:59:59.999Z'],
	['thisWeek', '2026-06-28T00:00:00.000Z', '2026-07-04T23:59:59.999Z'],
])('preserves both bounds for %s', async (preset, startDate, endDate) => {
	const { selectPreset, readFilters } = renderFilter();
	await selectPreset(preset);

	expect(getAppLogsDateRange(await readFilters())).toEqual({ startDate, endDate });
});

it('preserves the previous date when a recent preset crosses midnight', async () => {
	jest.setSystemTime(new Date('2026-07-01T00:02:45.789Z'));
	const { selectPreset, readFilters } = renderFilter();
	await selectPreset('last5Minutes');

	expect(getAppLogsDateRange(await readFilters())).toEqual({
		startDate: '2026-06-30T23:57:45.789Z',
		endDate: '2026-07-01T00:02:45.789Z',
	});
});

it('uses the custom date and time after applying a custom range over a preset', async () => {
	const { selectPreset, readFilters } = renderFilter();
	await selectPreset('last5Minutes');
	await selectPreset('pickCustomRange');
	const customRange = mockSetModal.mock.lastCall?.[0];

	act(() => {
		customRange?.props.onSave({ startDate: '2026-06-30', endDate: '2026-07-01', endTime: '03:15' });
	});

	expect(getAppLogsDateRange(await readFilters())).toEqual({
		startDate: '2026-06-30T00:00:00.000Z',
		endDate: '2026-07-01T03:15:00.000Z',
	});
});

it.each([
	['Start_Date', '2026-06-30', '2026-06-30T12:00:00.000Z', '2026-07-01T12:05:00.000Z'],
	['End_Time', '12:20', '2026-07-01T12:00:00.000Z', '2026-07-01T12:20:00.000Z'],
])('uses the manual range after editing %s', async (label, value, startDate, endDate) => {
	const { selectPreset, readFilters, user } = renderFilter();
	await selectPreset('last5Minutes');
	const input = screen.getByLabelText(label);
	await user.clear(input);
	await user.type(input, value);

	expect(getAppLogsDateRange(await readFilters())).toEqual({ startDate, endDate });
});

it('clears preset bounds when selecting All time or resetting the form', async () => {
	const { selectPreset, readFilters, user } = renderFilter();
	await selectPreset('last5Minutes');
	await selectPreset('all');
	expect(getAppLogsDateRange(await readFilters())).toEqual({});

	await selectPreset('last5Minutes');
	await user.click(screen.getByRole('button', { name: 'Clear filters' }));
	expect(getAppLogsDateRange(await readFilters())).toEqual({});
});
