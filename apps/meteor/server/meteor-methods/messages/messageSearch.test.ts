import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

let messageSearch: typeof import('./messageSearch').messageSearch;

describe('messageSearch', () => {
	const filterAccessibleRoomIds = sinon.stub();
	const findVisibleByRoomIdsAndSearchCriteria = sinon.stub().returns({ toArray: async () => [] });

	before(async () => {
		mock.module('@rocket.chat/core-services', {
			exports: {
				Authorization: { filterAccessibleRoomIds },
				Room: { getUserRoomIds: async () => ['allowed', 'denied'] },
				ClientSafeError: Error,
			},
		});
		mock.module('@rocket.chat/models', {
			exports: {
				Users: { findOneById: async () => ({ _id: 'searcher', username: 'searcher', roles: ['user'] }) },
				Messages: { findVisibleByRoomIdsAndSearchCriteria },
				readSecondaryPreferred: () => undefined,
			},
		});
		mock.module('../../lib/authorization/canAccessRoom', { exports: { canAccessRoomIdAsync: async () => true } });
		mock.module('../../settings', {
			exports: { settings: { get: (id: string) => id === 'Search.defaultProvider.GlobalSearchEnabled' } },
		});
		({ messageSearch } = await import('./messageSearch'));
	});

	after(() => mock.restoreAll());

	it('should search only the subscribed rooms that the user can access in a global search', async () => {
		filterAccessibleRoomIds.callsFake(async (rids: string[]) => rids.filter((rid) => rid === 'allowed'));

		await messageSearch('searcher', 'hello', undefined, 10, 20);

		expect(filterAccessibleRoomIds.lastCall.args).to.deep.equal([['allowed', 'denied'], { _id: 'searcher', roles: ['user'] }]);
		const [roomIds, , , options] = findVisibleByRoomIdsAndSearchCriteria.lastCall.args;
		expect(roomIds).to.deep.equal(['allowed']);
		expect(options).to.include({ skip: 20, limit: 10 });
	});
});
