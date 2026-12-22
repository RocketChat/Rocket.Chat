import { afterEach, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';

import { skipGroupChangeWhenDenied } from './socketGroupPermission';

const failWith = (code: string) => () => {
	throw Object.assign(new Error(code), { code });
};

describe('skipGroupChangeWhenDenied', () => {
	let consoleError: ReturnType<typeof mock.method<Console, 'error'>>;

	beforeEach(() => {
		consoleError = mock.method(console, 'error', () => undefined);
	});

	afterEach(() => mock.restoreAll());

	it('changes the group', () => {
		const changeGroup = mock.fn();
		skipGroupChangeWhenDenied('rocketchat', changeGroup);
		expect(changeGroup.mock.callCount()).to.equal(1);
		expect(consoleError.mock.callCount()).to.equal(0);
	});

	it('logs and goes on when the user may not change the group', () => {
		skipGroupChangeWhenDenied('rocketchat', failWith('EPERM'));
		skipGroupChangeWhenDenied('rocketchat', failWith('EACCES'));
		expect(consoleError.mock.calls.map((call) => call.arguments)).to.deep.equal([
			['Skipping UNIX_SOCKET_GROUP change for "rocketchat" because current user lacks permission.'],
			['Skipping UNIX_SOCKET_GROUP change for "rocketchat" because current user lacks permission.'],
		]);
	});

	it('fails on any other error', () => {
		expect(() => skipGroupChangeWhenDenied('rocketchat', failWith('ENOENT'))).to.throw('ENOENT');
		expect(consoleError.mock.callCount()).to.equal(0);
	});
});
