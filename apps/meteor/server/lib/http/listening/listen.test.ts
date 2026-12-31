import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';

import { listen } from './listen';

describe('listen', () => {
	let server: http.Server;

	beforeEach(() => {
		server = http.createServer((_req, res) => res.end('ok'));
		mock.method(process, 'on', () => process);
	});

	afterEach(async () => {
		mock.restoreAll();
		await new Promise((resolve) => server.close(resolve));
	});

	it('listens on PORT and BIND_IP', async () => {
		await new Promise<void>((resolve) => listen(server, resolve, { PORT: '0', BIND_IP: '127.0.0.1' }));
		expect((server.address() as AddressInfo).address).to.equal('127.0.0.1');
	});

	it('listens on the socket file at UNIX_SOCKET_PATH, with its mode', async () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-sock-'));
		try {
			const socketPath = path.join(dir, 'rc.sock');
			await new Promise<void>((resolve) =>
				listen(server, resolve, { UNIX_SOCKET_PATH: socketPath, UNIX_SOCKET_PERMISSIONS: '600', PORT: '0' }),
			);
			expect(server.address()).to.equal(socketPath);
			expect(fs.statSync(socketPath).mode & 0o777).to.equal(0o600);
		} finally {
			fs.rmSync(dir, { recursive: true, force: true });
		}
	});

	it('does not listen when PORT is invalid', () => {
		expect(() => listen(server, () => undefined, { PORT: 'abc' })).to.throw('Invalid PORT specified');
		expect(server.listening).to.be.false;
	});
});
