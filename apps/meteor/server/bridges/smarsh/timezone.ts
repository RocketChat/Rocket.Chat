import { TZDate, tzName } from '@date-fns/tz';
import { getTimezoneNames } from '@rocket.chat/tools';
import { format } from 'date-fns';

const FIXED_OFFSET_TIMEZONES = [
	...Array.from({ length: 12 }, (_, index) => `Etc/GMT+${index + 1}`),
	...Array.from({ length: 14 }, (_, index) => `Etc/GMT-${index + 1}`),
];

/** Every time zone an administrator can pick for the archive, including UTC and the ones with a fixed offset. */
export const getSmarshTimezones = (): string[] => [...new Set(['UTC', ...getTimezoneNames(), ...FIXED_OFFSET_TIMEZONES])];

/** Date and time of an archived message, followed by the time zone, as in `2026-01-15 09-30-00 PST`. */
export const formatSmarshTimestamp = (date: Date, timezone: string): string =>
	`${format(new TZDate(date, timezone), 'yyyy-MM-dd HH-mm-ss')} ${tzName(timezone, date, 'short')}`;
