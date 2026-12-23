import { UserStatus } from '@rocket.chat/core-typings';

import { LatestStatuses } from './latestStatuses.js';

describe('LatestStatuses', () => {
	it('keeps a status read when no change was heard after it began (presence R8)', () => {
		const statuses = new LatestStatuses();
		statuses.note('alice', UserStatus.ONLINE);
		const mark = statuses.mark();

		expect(statuses.since('alice', mark, UserStatus.ONLINE)).toBe(UserStatus.ONLINE);
		expect(statuses.since('bob', mark, UserStatus.OFFLINE)).toBe(UserStatus.OFFLINE);
	});

	it("replaces a status read with the user's change heard after it began (presence R8)", () => {
		const statuses = new LatestStatuses();
		const mark = statuses.mark();
		statuses.note('alice', UserStatus.ONLINE);
		statuses.note('bob', UserStatus.AWAY);

		expect(statuses.since('alice', mark, UserStatus.OFFLINE)).toBe(UserStatus.ONLINE);
		expect(statuses.since('bob', mark, UserStatus.OFFLINE)).toBe(UserStatus.AWAY);
	});

	it('lets an earlier change send the one heard after it, so two changes never leave the older last (presence R1)', () => {
		const statuses = new LatestStatuses();
		const first = statuses.note('alice', UserStatus.ONLINE);
		const second = statuses.note('alice', UserStatus.AWAY);

		expect(statuses.since('alice', first, UserStatus.ONLINE)).toBe(UserStatus.AWAY);
		expect(statuses.since('alice', second, UserStatus.AWAY)).toBe(UserStatus.AWAY);
	});
});
