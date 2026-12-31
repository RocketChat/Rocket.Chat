import { momentFormatToDateFns } from '@rocket.chat/tools';
import type { Locale } from 'date-fns';
import { differenceInCalendarDays } from 'date-fns/differenceInCalendarDays';
import { format } from 'date-fns/format';
import { formatDistanceToNow } from 'date-fns/formatDistanceToNow';
import { formatDuration } from 'date-fns/formatDuration';
import { intervalToDuration } from 'date-fns/intervalToDuration';
import { parse } from 'date-fns/parse';

export type DateInput = string | Date | number;

const FALLBACK_FORMAT = 'PPP p'; // date-fns equivalent of moment's LLL

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Normalize a date input to a Date.
 *
 * Calendar-date-only strings (`yyyy-MM-dd`, e.g. produced by an `<input type="date">`)
 * are parsed in LOCAL time, the way Moment.js did before the date-fns migration.
 * `new Date('2026-07-02')` instead parses as UTC midnight, which renders as the
 * previous day in negative-offset timezones (e.g. UTC-3 shows "Jul 1"). Full ISO
 * datetimes, numbers and Date objects keep their original instant semantics.
 */
export const toDate = (date: DateInput): Date => {
	if (date instanceof Date) {
		return date;
	}
	if (typeof date === 'string' && DATE_ONLY_RE.test(date)) {
		return parse(date, 'yyyy-MM-dd', new Date());
	}
	return new Date(date);
};

const safeFormat = (d: Date, momentFormat: string, locale?: Locale): string => {
	const options = {
		...(locale && { locale }),
		useAdditionalWeekYearTokens: true,
		useAdditionalDayOfYearTokens: true,
	};
	try {
		return format(d, momentFormatToDateFns(momentFormat), options);
	} catch {
		return format(d, FALLBACK_FORMAT, options);
	}
};

export const formatDate = (date: DateInput, formatStr: string, locale?: Locale): string => {
	return safeFormat(toDate(date), formatStr, locale);
};

export const formatTimeAgo = (
	date: DateInput,
	options: {
		yesterdayLabel: string;
		sameDayFormat: string;
		lastDayFormat?: string; // if set, show "Yesterday" + format(time, lastDayFormat)
		lastWeekFormat: string;
		otherFormat: string;
		otherYearFormat: string;
	},
	locale?: Locale,
): string => {
	const d = toDate(date);
	const now = new Date();
	const diffDays = differenceInCalendarDays(now, d);

	if (diffDays === 0) {
		return safeFormat(d, options.sameDayFormat, locale);
	}
	if (diffDays === 1) {
		if (options.lastDayFormat) {
			return `${options.yesterdayLabel} ${safeFormat(d, options.lastDayFormat, locale)}`;
		}
		return options.yesterdayLabel;
	}
	if (diffDays > 1 && diffDays < 7) {
		return safeFormat(d, options.lastWeekFormat, locale);
	}
	const diffYears = now.getFullYear() - d.getFullYear();
	const fmt = diffYears !== 0 ? options.otherYearFormat : options.otherFormat;
	return safeFormat(d, fmt, locale);
};

export const formatFromNow = (date: DateInput, addSuffix: boolean, locale?: Locale): string => {
	return formatDistanceToNow(toDate(date), { addSuffix, locale });
};

export const formatDurationMs = (timeMs: number, locale?: Locale): string => {
	const duration = intervalToDuration({ start: 0, end: timeMs });
	return formatDuration(duration, { locale });
};
