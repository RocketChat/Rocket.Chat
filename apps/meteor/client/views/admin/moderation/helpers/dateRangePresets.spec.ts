import { de } from 'date-fns/locale/de';
import { enUS } from 'date-fns/locale/en-US';
import { setDefaultOptions } from 'date-fns/setDefaultOptions';

import { getPresetRange } from './dateRangePresets';

// Built from local date parts on purpose: the presets are calendar days in the
// viewer's own timezone, so the tests must not depend on the runner's offset.
const tuesday = new Date(2026, 11, 15, 10, 30);
const sunday = new Date(2026, 11, 13, 8, 0);

describe('getPresetRange', () => {
	it('runs from the start of the current week to today', () => {
		expect(getPresetRange('thisWeek', tuesday)).toEqual({ start: '2026-12-13', end: '2026-12-15' });
	});

	it('covers the whole previous calendar week', () => {
		expect(getPresetRange('previousWeek', tuesday)).toEqual({ start: '2026-12-06', end: '2026-12-12' });
	});

	it('leaves no day in both week presets', () => {
		const previousWeek = getPresetRange('previousWeek', tuesday);
		const thisWeek = getPresetRange('thisWeek', tuesday);

		expect(previousWeek.end < thisWeek.start).toBe(true);
	});

	it('keeps a single day for today and yesterday', () => {
		expect(getPresetRange('today', tuesday)).toEqual({ start: '2026-12-15', end: '2026-12-15' });
		expect(getPresetRange('yesterday', tuesday)).toEqual({ start: '2026-12-14', end: '2026-12-14' });
	});

	it('starts this week on the current day when today is the first day of the week', () => {
		expect(getPresetRange('thisWeek', sunday)).toEqual({ start: '2026-12-13', end: '2026-12-13' });
		expect(getPresetRange('previousWeek', sunday)).toEqual({ start: '2026-12-06', end: '2026-12-12' });
	});

	it('runs from the first of the month to today', () => {
		expect(getPresetRange('thisMonth', tuesday)).toEqual({ start: '2026-12-01', end: '2026-12-15' });
	});

	it('sends no bounds for all dates', () => {
		expect(getPresetRange('alldates', tuesday)).toEqual({ start: '', end: '' });
	});

	it('keeps Sunday first when the app locale starts weeks on Monday', () => {
		setDefaultOptions({ locale: de });
		try {
			expect(getPresetRange('thisWeek', tuesday)).toEqual({ start: '2026-12-13', end: '2026-12-15' });
			expect(getPresetRange('previousWeek', tuesday)).toEqual({ start: '2026-12-06', end: '2026-12-12' });
		} finally {
			setDefaultOptions({ locale: enUS });
		}
	});
});
