import { describe, it } from 'node:test';

import { expect } from 'chai';

import { parseListenOptions } from './listenOptions';

describe('parseListenOptions', () => {
	it('listens on PORT on every IPv4 address', () => {
		expect(parseListenOptions({ PORT: '3000' })).to.deep.equal({ port: 3000, host: '0.0.0.0' });
	});

	it('listens on BIND_IP when set', () => {
		expect(parseListenOptions({ PORT: '3000', BIND_IP: '127.0.0.1' })).to.deep.equal({ port: 3000, host: '127.0.0.1' });
		expect(parseListenOptions({ PORT: '3000', BIND_IP: '::1' })).to.deep.equal({ port: 3000, host: '::1' });
		expect(parseListenOptions({ PORT: '3000', BIND_IP: '' })).to.deep.equal({ port: 3000, host: '0.0.0.0' });
	});

	it('listens on a random port when PORT is unset or empty', () => {
		expect(parseListenOptions({})).to.deep.equal({ port: 0, host: '0.0.0.0' });
		expect(parseListenOptions({ PORT: '' })).to.deep.equal({ port: 0, host: '0.0.0.0' });
		expect(parseListenOptions({ BIND_IP: '127.0.0.1' })).to.deep.equal({ port: 0, host: '127.0.0.1' });
	});

	it('refuses a PORT that is not a number', () => {
		for (const PORT of ['abc', '3000abc', 'NaN', '/tmp/rc.sock', '\\\\.\\pip\\x']) {
			expect(() => parseListenOptions({ PORT }), PORT).to.throw(Error, /^Invalid PORT specified$/);
		}
	});

	it('listens on the socket file at UNIX_SOCKET_PATH instead of any port', () => {
		expect(parseListenOptions({ UNIX_SOCKET_PATH: '/var/run/rc.sock' })).to.deep.equal({ socketFile: '/var/run/rc.sock' });
		expect(parseListenOptions({ UNIX_SOCKET_PATH: '/var/run/rc.sock', PORT: 'abc', BIND_IP: '127.0.0.1' })).to.deep.equal({
			socketFile: '/var/run/rc.sock',
		});
	});

	it('ignores an empty UNIX_SOCKET_PATH', () => {
		expect(parseListenOptions({ UNIX_SOCKET_PATH: '', PORT: '3000' })).to.deep.equal({ port: 3000, host: '0.0.0.0' });
	});
});
