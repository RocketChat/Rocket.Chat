import { tz } from '@date-fns/tz';
import { endOfDay, parse, startOfDay } from 'date-fns';

export const DAY_IN_MS = 24 * 60 * 60 * 1000;

/** The first and last instants of a range of days in a time zone. The time part of the inputs, if any, is ignored. */
export const parseDayRange = (from = '', to = '', timezone: string): { from: Date; to: Date } => {
	const parseDay = (value: string) => parse(value.split(/[T ]/)[0], 'yyyy-MM-dd', new Date(), { in: tz(timezone) });
	return {
		from: new Date(startOfDay(parseDay(from)).getTime()),
		to: new Date(endOfDay(parseDay(to)).getTime()),
	};
};

/** Every UTC day from the one containing `from` to the one containing `to`. */
export function* dayIterator(from: Date, to: Date): Generator<Date> {
	for (let day = new Date(from).setUTCHours(0, 0, 0, 0); day <= to.getTime(); day += DAY_IN_MS) {
		yield new Date(day);
	}
}
