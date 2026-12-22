import { expect } from 'chai';
import { beforeEach, describe, it } from 'mocha';
import p from 'proxyquire';
import sinon from 'sinon';

const settingsGet = sinon.stub();
const findUsersByUsernames = sinon.stub();

const { normalizeMessagesForUser } = p.noCallThru().load('../../../../../../app/utils/server/lib/normalizeMessagesForUser', {
	'@rocket.chat/models': { Users: { findUsersByUsernames } },
	'../../../settings/server': { settings: { get: settingsGet } },
});

describe('normalizeMessagesForUser', () => {
	beforeEach(() => {
		settingsGet.reset();
		findUsersByUsernames.reset();
		findUsersByUsernames.returns({ toArray: async () => [{ username: 'alice', name: 'Alice Real' }] });
	});

	for (const useRealName of [true, false]) {
		it(`should return only the public identity of the message author (real names: ${useRealName})`, async () => {
			settingsGet.withArgs('UI_Use_Real_Name').returns(useRealName);

			const [message] = await normalizeMessagesForUser(
				[{ u: { _id: 'u', username: 'alice', name: 'Alice', statusText: 'busy' } }],
				'viewer',
			);

			expect(message.u).to.deep.equal({ _id: 'u', username: 'alice', name: useRealName ? 'Alice Real' : 'Alice' });
		});
	}
});
