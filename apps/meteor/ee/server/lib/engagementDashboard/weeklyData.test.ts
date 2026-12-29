import { beforeEach, describe, it } from 'node:test';

import { expect } from 'chai';
import p from 'proxyquire';
import sinon from 'sinon';

const getMessagesSentTotalByDateMock = sinon.stub();
const getTotalOfRegisteredUsersByDateMock = sinon.stub();

const { findWeeklyMessagesSentData } = p.noCallThru().load('./messages.ts', {
	'@rocket.chat/models': { Analytics: { getMessagesSentTotalByDate: getMessagesSentTotalByDateMock }, Messages: {} },
	'../../../../server/lib/rooms/roomCoordinator': { roomCoordinator: {} },
});

const { findWeeklyUsersRegisteredData } = p.noCallThru().load('./users.ts', {
	'@rocket.chat/models': { Analytics: { getTotalOfRegisteredUsersByDate: getTotalOfRegisteredUsersByDateMock }, Sessions: {}, Users: {} },
});

[
	{ name: 'findWeeklyMessagesSentData', find: findWeeklyMessagesSentData, query: getMessagesSentTotalByDateMock },
	{ name: 'findWeeklyUsersRegisteredData', find: findWeeklyUsersRegisteredData, query: getTotalOfRegisteredUsersByDateMock },
].forEach(({ name, find, query }) => {
	describe(name, () => {
		beforeEach(() => {
			query.reset();
			query.returns({ toArray: async () => [] });
		});

		it('compares against a previous period as long as the requested one', async () => {
			await find({ start: new Date(2026, 9, 23, 0, 0, 0, 0), end: new Date(2026, 9, 29, 23, 59, 59, 999) });

			const [current, previous] = query.args.map(([{ start, end }]) => ({ start, end }));

			expect(current).to.deep.equal({ start: 20261023, end: 20261029 });
			expect(previous).to.deep.equal({ start: 20261016, end: 20261022 });
		});
	});
});
