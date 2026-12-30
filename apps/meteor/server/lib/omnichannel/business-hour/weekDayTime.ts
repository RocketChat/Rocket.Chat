import { TZDate } from '@date-fns/tz';
import { format, set, setDay } from 'date-fns';

const WEEK_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Position of an English week day name in a cron expression, Sunday being 0. */
export const getWeekDayIndex = (day: string): number => {
	const index = WEEK_DAYS.indexOf(day);
	if (index === -1) {
		throw new Error('error-invalid-week-day');
	}
	return index;
};

/** The given week day and `HH:mm` time in the current week, which starts on Sunday. Uses the server's time zone by default. */
export const getWeekDayTime = (day: string, time: string, timezone?: string): Date => {
	const [hours, minutes = 0] = time.split(':').map(Number);
	const now = timezone ? TZDate.tz(timezone) : new Date();
	return set(setDay(now, getWeekDayIndex(day)), { hours, minutes, seconds: 0, milliseconds: 0 });
};

export const formatInUtc = (date: Date, dateFormat: string): string => format(new TZDate(date, 'UTC'), dateFormat);

/** Current UTC offset of a time zone, such as `-03:00`. */
export const getUtcOffset = (timezone: string): string => format(TZDate.tz(timezone), 'xxx');
