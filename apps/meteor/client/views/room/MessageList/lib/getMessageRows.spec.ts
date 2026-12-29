import { createFakeMessage } from '../../../../../tests/mocks/data';
import { getMessageRows } from './getMessageRows';

const u = { _id: 'grace-id', username: 'grace', name: 'Grace Hopper' };
const at = (time: string) => new Date(`2026-11-03T${time}`);
const options = { groupingPeriod: 300, firstUnreadMessageId: undefined };

describe('getMessageRows', () => {
	it('groups a message with the one before it when the same person sent both in the grouping period', () => {
		const rows = getMessageRows(
			[
				createFakeMessage({ _id: 'a', u, ts: at('10:00:00') }),
				createFakeMessage({ _id: 'b', u, ts: at('10:01:00') }),
				createFakeMessage({ _id: 'c', u, ts: at('10:30:00') }),
			],
			options,
		);

		expect(rows.map(({ sequential }) => sequential)).toEqual([false, true, false]);
	});

	it('starts a day at the first message and at the first one of each next day', () => {
		const rows = getMessageRows(
			[
				createFakeMessage({ _id: 'a', u, ts: at('10:00:00') }),
				createFakeMessage({ _id: 'b', u, ts: at('10:01:00') }),
				createFakeMessage({ _id: 'c', u, ts: new Date('2026-11-05T10:00:00') }),
			],
			options,
		);

		expect(rows.map(({ newDay }) => newDay)).toEqual([true, false, true]);
	});

	it('puts the unread divider on the first unread message only', () => {
		const rows = getMessageRows(
			[createFakeMessage({ _id: 'a', u }), createFakeMessage({ _id: 'b', u }), createFakeMessage({ _id: 'c', u })],
			{ ...options, firstUnreadMessageId: 'b' },
		);

		expect(rows.map(({ showUnreadDivider }) => showUnreadDivider)).toEqual([false, true, false]);
	});

	it('lists system messages and thread replies as something other than a room message', () => {
		const rows = getMessageRows(
			[createFakeMessage({ _id: 'a', u }), createFakeMessage({ _id: 'b', u, t: 'uj' }), createFakeMessage({ _id: 'c', u, tmid: 'a' })],
			options,
		);

		expect(rows.map(({ system, visible }) => ({ system, visible }))).toEqual([
			{ system: false, visible: true },
			{ system: true, visible: false },
			{ system: false, visible: false },
		]);
	});
});
