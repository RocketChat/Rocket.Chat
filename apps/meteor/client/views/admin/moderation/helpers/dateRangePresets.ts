import { endOfWeek } from 'date-fns/endOfWeek';
import { format } from 'date-fns/format';
import { startOfMonth } from 'date-fns/startOfMonth';
import { startOfWeek } from 'date-fns/startOfWeek';
import { subDays } from 'date-fns/subDays';
import { subWeeks } from 'date-fns/subWeeks';

export type DateRangePreset = 'today' | 'yesterday' | 'thisWeek' | 'previousWeek' | 'thisMonth' | 'alldates';

export type DateRange = { start: string; end: string };

const formatToDateInput = (date: Date) => format(date, 'yyyy-MM-dd');

// The app sets a global date-fns locale (setDateFnsLocale), and several of those
// locales start the week on Monday. The presets are defined as Sunday to
// Saturday whatever the viewer's locale is, so the boundary is passed in.
const WEEK_OPTIONS = { weekStartsOn: 0 } as const;

/**
 * The range a preset stands for, as `yyyy-MM-dd` strings.
 *
 * The week presets follow the calendar week (Sunday to Saturday) instead of
 * counting days back from today, so consecutive presets never share a day.
 */
export const getPresetRange = (preset: DateRangePreset, now: Date = new Date()): DateRange => {
	switch (preset) {
		case 'today':
			return { start: formatToDateInput(now), end: formatToDateInput(now) };
		case 'yesterday': {
			const yesterday = subDays(now, 1);
			return { start: formatToDateInput(yesterday), end: formatToDateInput(yesterday) };
		}
		case 'thisWeek':
			// From the first day of the current week up to today: the rest of
			// the week has not happened yet.
			return { start: formatToDateInput(startOfWeek(now, WEEK_OPTIONS)), end: formatToDateInput(now) };
		case 'previousWeek': {
			const lastWeek = subWeeks(now, 1);
			return {
				start: formatToDateInput(startOfWeek(lastWeek, WEEK_OPTIONS)),
				end: formatToDateInput(endOfWeek(lastWeek, WEEK_OPTIONS)),
			};
		}
		case 'thisMonth':
			return { start: formatToDateInput(startOfMonth(now)), end: formatToDateInput(now) };
		case 'alldates':
			return { start: '', end: '' };
		default:
			return { start: '', end: '' };
	}
};
