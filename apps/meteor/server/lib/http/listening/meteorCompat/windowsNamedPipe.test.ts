import { describe, it } from 'node:test';

import { expect } from 'chai';

import { parseListenOptions } from '../listenOptions';
import { isWindowsNamedPipe } from './windowsNamedPipe';

// The expectations are what Meteor's webapp 2.3.0 does with the same `PORT`.
describe('isWindowsNamedPipe', () => {
	it('accepts the pipe names Meteor accepts', () => {
		for (const port of [
			'\\\\.\\pipe\\rocketchat',
			'\\\\?\\pipe\\rocketchat',
			'\\.\\pipe\\rocketchat',
			'\\\\server\\pipe\\name',
			'\\\\.\\pipe\\',
			'\\x\\pipex',
			'a\\b\\pipe\\c',
		]) {
			expect(isWindowsNamedPipe(port), port).to.be.true;
		}
	});

	it('refuses what Meteor does not take for a pipe', () => {
		for (const port of ['3000', '//./pipe/rocketchat', 'pipe', '\\pipe\\rocketchat', '\\\\.\\PIPE\\rocketchat']) {
			expect(isWindowsNamedPipe(port), port).to.be.false;
		}
	});

	it('makes the server listen on the pipe named in PORT', () => {
		expect(parseListenOptions({ PORT: '\\\\.\\pipe\\rocketchat', BIND_IP: '127.0.0.1' })).to.deep.equal({
			path: '\\\\.\\pipe\\rocketchat',
		});
	});
});
