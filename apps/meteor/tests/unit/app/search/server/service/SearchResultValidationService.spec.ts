import { expect } from 'chai';
import { describe, it } from 'mocha';
import p from 'proxyquire';
import sinon from 'sinon';

const { SearchResultValidationService } = p.noCallThru().load('../../../../../../app/search/server/service/SearchResultValidationService', {
	'@rocket.chat/models': {
		Users: { findOneById: sinon.stub().resolves({ _id: 'author', username: 'alice' }) },
		Rooms: { findOneById: sinon.stub().resolves({ _id: 'room1', name: 'general', t: 'c' }) },
	},
	'meteor/meteor': { Meteor: { userId: () => 'viewer' } },
	'../../../authorization/server': { canAccessRoomAsync: sinon.stub().resolves(true) },
	'../logger/logger': { SearchLogger: { debug: sinon.stub() } },
});

describe('SearchResultValidationService', () => {
	it('should return only the public identity of message authors', async () => {
		const result = await new SearchResultValidationService().validateSearchResult({
			message: {
				docs: [
					{
						_id: 'msg1',
						rid: 'room1',
						msg: 'hello',
						u: { _id: 'author', username: 'alice', name: 'Alice', emails: [{ address: 'alice@example.com', verified: true }] },
					},
				],
			},
		});

		expect(result.message.docs[0].u).to.deep.equal({ _id: 'author', username: 'alice', name: 'Alice' });
	});
});
