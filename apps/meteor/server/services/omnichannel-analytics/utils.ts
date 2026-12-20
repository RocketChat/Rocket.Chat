import type moment from 'moment-timezone';

export async function* dayIterator(from: moment.Moment, to: moment.Moment): AsyncGenerator<moment.Moment> {
	const m = from.clone().startOf('day');
	const f = to.clone().startOf('day');
	while (m.diff(f, 'days') <= 0) {
		yield m;
		m.add(1, 'days');
	}
}
