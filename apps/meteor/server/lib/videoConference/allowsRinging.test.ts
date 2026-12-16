import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const hasPermissionAsync = sinon.stub();

let allowsRinging: typeof import('./allowsRinging').allowsRinging;

describe('allowsRinging', () => {
	const user = { _id: 'user1', roles: ['user'] };

	before(async () => {
		mock.module('../authorization/hasPermission', { exports: { hasPermissionAsync } });
		({ allowsRinging } = await import('./allowsRinging'));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		hasPermissionAsync.reset();
		hasPermissionAsync.resolves(true);
	});

	it('rings when asked by someone who may ring', async () => {
		expect(await allowsRinging(user, true)).to.be.true;
		expect(hasPermissionAsync.calledOnceWith(user, 'videoconf-ring-users')).to.be.true;
	});

	it('does not ring when not asked', async () => {
		expect(await allowsRinging(user, false)).to.be.false;
		expect(await allowsRinging(user, undefined)).to.be.false;
		expect(hasPermissionAsync.called).to.be.false;
	});

	it('does not ring for someone without videoconf-ring-users', async () => {
		hasPermissionAsync.resolves(false);

		expect(await allowsRinging(user, true)).to.be.false;
	});
});
