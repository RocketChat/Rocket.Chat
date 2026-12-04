import { before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const settingsGet = sinon.stub();
const findUsersByUsernames = sinon.stub();
const getMessageReader = sinon.stub();

let normalizeMessagesForUser: any;

before(async () => {
	mock.module('../../../settings', { exports: { settings: { get: settingsGet } } });
	mock.module('../../../hooks/messages/messageReader', { exports: { getMessageReader: (uid?: string) => getMessageReader(uid) } });
	({ normalizeMessagesForUser } = await import('./normalizeMessagesForUser'));
});

describe('normalizeMessagesForUser', () => {
	before(() => {
		mockModel('Users', { findUsersByUsernames });
	});

	beforeEach(() => {
		settingsGet.reset();
		settingsGet.withArgs('UI_Use_Real_Name').returns(true);
		findUsersByUsernames.reset();
		findUsersByUsernames.returns({ toArray: async () => [{ username: 'alice', name: 'Alice Real' }] });
		getMessageReader.reset();
		getMessageReader.resolves('unrestricted');
	});

	it('should leave out the labelled messages the reader is not cleared for', async () => {
		getMessageReader.withArgs('reader').resolves([{ policyId: '1', classifications: ['1'], keys: ['a'] }]);
		const label = { policyId: '1', classification: '1', categories: [] };
		const messages = await normalizeMessagesForUser(
			[
				{ _id: 'plain', u: { _id: 'u1', username: 'alice' } },
				{
					_id: 'cleared',
					u: { _id: 'u1', username: 'alice' },
					securityLabel: label,
					securityAccess: { policyId: '1', classification: '1', required: ['a'], anyOf: [] },
				},
				{
					_id: 'uncleared',
					u: { _id: 'u1', username: 'alice' },
					securityLabel: label,
					securityAccess: { policyId: '1', classification: '1', required: ['b'], anyOf: [] },
				},
				{ _id: 'no-requirement', u: { _id: 'u1', username: 'alice' }, securityLabel: label },
			],
			'reader',
		);

		expect(messages.map(({ _id }: { _id: string }) => _id)).to.deep.equal(['plain', 'cleared']);
	});

	it('should show the real name of the reacting users', async () => {
		const [message] = await normalizeMessagesForUser(
			[{ u: { _id: 'u', username: 'alice' }, reactions: { ':smile:': { usernames: ['alice'] } } }],
			'viewer',
		);

		expect(message.reactions[':smile:'].names).to.deep.equal(['Alice Real']);
	});

	[true, false].forEach((useRealName) => {
		it(`should return only the public identity of the message author (real names: ${useRealName})`, async () => {
			settingsGet.withArgs('UI_Use_Real_Name').returns(useRealName);

			const [message] = await normalizeMessagesForUser(
				[{ u: { _id: 'u', username: 'alice', name: 'Alice', statusText: 'busy' } }],
				'viewer',
			);

			expect(message.u).to.deep.equal({ _id: 'u', username: 'alice', name: useRealName ? 'Alice Real' : 'Alice' });
		});
	});

	it('should not fail on a reaction that has no list of usernames', async () => {
		const [message] = await normalizeMessagesForUser(
			[
				{
					u: { _id: 'u', username: 'alice' },
					reactions: { ':smile:': {}, ':cry:': { usernames: 'alice' }, ':wink:': { usernames: ['alice'] } },
				},
			],
			'viewer',
		);

		expect(message.reactions[':wink:'].names).to.deep.equal(['Alice Real']);
		expect(message.reactions[':smile:']).to.deep.equal({ usernames: [], names: [] });
		expect(message.reactions[':cry:']).to.deep.equal({ usernames: [], names: [] });
	});
});
