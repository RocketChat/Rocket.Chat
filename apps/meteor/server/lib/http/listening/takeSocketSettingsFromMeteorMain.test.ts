import { describe, it } from 'node:test';

import { expect } from 'chai';

import { takeSocketSettingsFromMeteorMain } from './takeSocketSettingsFromMeteorMain';

describe('takeSocketSettingsFromMeteorMain', () => {
	it('takes the socket settings out of the environment and returns them', () => {
		const env = {
			UNIX_SOCKET_PATH: '/var/run/rc.sock',
			UNIX_SOCKET_PERMISSIONS: '660',
			UNIX_SOCKET_GROUP: 'rocketchat',
			PORT: '3000',
			BIND_IP: '127.0.0.1',
		};
		expect(takeSocketSettingsFromMeteorMain(env)).to.deep.equal({
			UNIX_SOCKET_PATH: '/var/run/rc.sock',
			UNIX_SOCKET_PERMISSIONS: '660',
			UNIX_SOCKET_GROUP: 'rocketchat',
		});
		expect(env).to.deep.equal({ PORT: '3000', BIND_IP: '127.0.0.1' });
	});

	it('takes the path alone when it is the only setting', () => {
		const env: NodeJS.ProcessEnv = { UNIX_SOCKET_PATH: '/var/run/rc.sock' };
		expect(takeSocketSettingsFromMeteorMain(env)).to.deep.include({ UNIX_SOCKET_PATH: '/var/run/rc.sock' });
		expect(env).to.deep.equal({});
	});

	it('leaves the environment alone without a socket path', () => {
		for (const env of [
			{ PORT: 'abc', UNIX_SOCKET_PERMISSIONS: '660' },
			{ UNIX_SOCKET_PATH: '', UNIX_SOCKET_GROUP: 'rocketchat' },
		]) {
			const before = { ...env };
			expect(takeSocketSettingsFromMeteorMain(env)).to.deep.equal({});
			expect(env).to.deep.equal(before);
		}
	});

	// Meteor's main reads PORT once the socket path is gone, and refuses what is neither a number nor a pipe name
	it('takes out a PORT that Meteor would refuse, since the socket makes it unused', () => {
		const env: NodeJS.ProcessEnv = { UNIX_SOCKET_PATH: '/var/run/rc.sock', PORT: 'abc' };
		takeSocketSettingsFromMeteorMain(env);
		expect(env).to.not.have.property('PORT');
	});

	it('keeps a PORT that Meteor would accept', () => {
		for (const PORT of ['3000', ' 3000 ', '70000', '0x10', '\\\\.\\pipe\\rocketchat', '']) {
			const env: NodeJS.ProcessEnv = { UNIX_SOCKET_PATH: '/var/run/rc.sock', PORT };
			takeSocketSettingsFromMeteorMain(env);
			expect(env.PORT, PORT).to.equal(PORT);
		}
	});
});
