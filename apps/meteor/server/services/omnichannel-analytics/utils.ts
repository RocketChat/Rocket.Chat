import moment from 'moment-timezone';

export async function* dayIterator(from: moment.Moment, to: moment.Moment): AsyncGenerator<moment.Moment> {
	const m = from.clone().startOf('day');
	const f = to.clone().startOf('day');
	while (m.diff(f, 'days') <= 0) {
		yield m;
		m.add(1, 'days');
	}
}

export function getDayRange(day: moment.Moment, timezone: string): { start: moment.Moment; end: moment.Moment } {
	const nextDay = day.clone().add(1, 'day');
	return {
		start: moment.tz(day.format('YYYY-MM-DD'), timezone),
		// Taken from the next day because clock changes can skip or repeat midnight.
		end: moment.tz(nextDay.format('YYYY-MM-DD'), timezone).subtract(1, 'millisecond'),
	};
}
