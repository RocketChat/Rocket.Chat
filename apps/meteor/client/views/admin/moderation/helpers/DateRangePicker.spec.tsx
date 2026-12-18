import { render } from '@testing-library/react';

import DateRangePicker from './DateRangePicker';

beforeEach(() => {
	jest.useFakeTimers();
	jest.setSystemTime(new Date(2026, 11, 15, 12));
});

afterEach(() => {
	jest.useRealTimers();
});

it.each([
	['thisWeek', '2026-12-13', '2026-12-15'],
	['previousWeek', '2026-12-06', '2026-12-12'],
	['today', '2026-12-15', '2026-12-15'],
	['yesterday', '2026-12-14', '2026-12-14'],
	['thisMonth', '2026-12-01', '2026-12-15'],
	['alldates', '', ''],
] as const)('returns the expected date range for %s', (preset, start, end) => {
	const onChange = jest.fn();
	render(<DateRangePicker defaultSelectedKey={preset} onChange={onChange} />);

	expect(onChange).toHaveBeenCalledWith({ start, end });
});
