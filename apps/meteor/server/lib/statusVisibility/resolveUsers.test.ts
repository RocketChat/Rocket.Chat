import { before, beforeEach, describe, it } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { resolveUsersByIds, resolveUsersByUsernames } from './resolveUsers';

const usersByUsernames = sinon.stub();
const usersByIds = sinon.stub();

describe('status visibility user resolution', () => {
	before(() => {
		mockModel('Users', {
			findByUsernames: (...args: unknown[]) => usersByUsernames(...args),
			findByIds: (...args: unknown[]) => usersByIds(...args),
		});
	});

	beforeEach(() => {
		usersByUsernames.reset();
		usersByIds.reset();
	});

	it('pairs every resolved id with its username in either direction', async () => {
		usersByUsernames.returns([
			{ _id: 'bbb222', username: 'bruno' },
			{ _id: 'ccc333', username: 'carla' },
		]);

		const byUsername = await resolveUsersByUsernames(['bruno', 'ghost', 'carla']);

		expect(byUsername.usernames).to.deep.equal(['bruno', 'carla']);
		expect(byUsername.ids).to.deep.equal(['bbb222', 'ccc333']);

		usersByIds.returns([{ _id: 'bbb222', username: 'bruno' }]);

		const byId = await resolveUsersByIds(['bbb222', 'missing']);

		expect(byId.usernames).to.deep.equal(['bruno']);
		expect(byId.ids).to.deep.equal(['bbb222']);
	});

	it('resolves to empty arrays without touching the database', async () => {
		const { ids, usernames } = await resolveUsersByUsernames([]);

		expect(ids).to.deep.equal([]);
		expect(usernames).to.deep.equal([]);
		expect(usersByUsernames.called).to.be.false;
		expect((await resolveUsersByIds([])).ids).to.deep.equal([]);
		expect(usersByIds.called).to.be.false;
	});
});
