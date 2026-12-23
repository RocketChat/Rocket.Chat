import { after, before, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

let SearchResultValidationService: any;

describe('SearchResultValidationService', () => {
	before(async () => {
		mock.module(require.resolve('meteor/meteor'), { exports: { Meteor: { userId: () => 'viewer' } } });
		mock.module('../../authorization', { exports: { canAccessRoomAsync: sinon.stub().resolves(true) } });
		mock.module('../logger/logger', { exports: { SearchLogger: { debug: sinon.stub() } } });
		({ SearchResultValidationService } = await import('./SearchResultValidationService'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Users', { findOneById: sinon.stub().resolves({ _id: 'author', username: 'alice' }) });
		mockModel('Rooms', { findOneById: sinon.stub().resolves({ _id: 'room1', name: 'general', t: 'c' }) });
	});

	it('drops previously indexed Megolm hits but keeps native results', async () => {
		const native = { _id: 'native', rid: 'room1', t: 'e2e', u: { _id: 'author' }, content: { algorithm: 'rc.v1.aes-sha2' } };
		const matrix = { ...native, _id: 'matrix', content: { algorithm: 'm.megolm.v1.aes-sha2', ciphertext: 'private' } };
		const result = await new SearchResultValidationService().validateSearchResult({ message: { docs: [matrix, native] } });
		expect(result.message.docs.map(({ _id }: { _id: string }) => _id)).to.deep.equal(['native']);
	});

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
