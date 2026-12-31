import { spawn } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';

import { listenOnSocketFile, removeSocketFile, removeSocketFileOnExit, removeStaleSocketFile } from './socketFile';

const tempDirs: string[] = [];
const servers: http.Server[] = [];

describe('socketFile', () => {
	after(() => tempDirs.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

	const socketPathInTempDir = () => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-sock-'));
		tempDirs.push(dir);
		return path.join(dir, 'rc.sock');
	};

	// what a killed process leaves: the file, with nothing listening on it
	const leaveStaleSocket = async (socketPath: string) => {
		const child = spawn(process.execPath, [
			'-e',
			`require('net').createServer().listen(${JSON.stringify(socketPath)}, () => console.log('up'))`,
		]);
		await once(child.stdout, 'data');
		child.kill('SIGKILL');
		await once(child, 'exit');
		expect(fs.statSync(socketPath).isSocket()).to.be.true;
	};

	const answers = (socketPath: string) =>
		new Promise<number | undefined>((resolve, reject) => {
			http
				.get({ socketPath, path: '/' }, (res) => {
					res.resume();
					resolve(res.statusCode);
				})
				.on('error', reject);
		});

	const newServer = () => {
		const server = http.createServer((_req, res) => res.end('ok'));
		servers.push(server);
		return server;
	};

	const processEventsRegistered = () => (process.on as unknown as ReturnType<typeof mock.fn>).mock.calls.map((call) => call.arguments[0]);

	const ownGroupName = () =>
		fs
			.readFileSync('/etc/group', 'utf8')
			.split('\n')
			.find((line) => line.split(':')[2] === String(process.getgid?.()))
			?.split(':')[0];

	const failWith = (code: string) => () => {
		throw Object.assign(new Error(code), { code });
	};

	const listening = (server: http.Server) =>
		new Promise<void>((resolve) => (server.listening ? resolve() : server.once('listening', resolve)));

	describe('listenOnSocketFile', () => {
		// the clean-up it registers on the process is covered by removeSocketFileOnExit and removeSocketFileOnSignals
		beforeEach(() => mock.method(process, 'on', () => process));

		afterEach(async () => {
			mock.restoreAll();
			await Promise.all(servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))));
		});

		it('listens on the socket file', async () => {
			const socketPath = socketPathInTempDir();
			const onListening = mock.fn();
			const server = newServer();
			listenOnSocketFile(server, socketPath, {}, onListening);
			await listening(server);
			expect(await answers(socketPath)).to.equal(200);
			expect(onListening.mock.callCount()).to.equal(1);
		});

		it('replaces the socket file a previous run left', async () => {
			const socketPath = socketPathInTempDir();
			await leaveStaleSocket(socketPath);
			const server = newServer();
			listenOnSocketFile(server, socketPath, {}, () => undefined);
			await listening(server);
			expect(await answers(socketPath)).to.equal(200);
		});

		it('refuses a path that holds something else than a socket, and leaves it there', () => {
			const socketPath = socketPathInTempDir();
			fs.writeFileSync(socketPath, 'data');
			const server = newServer();
			expect(() => listenOnSocketFile(server, socketPath, {}, () => undefined)).to.throw(
				`An existing file was found at "${socketPath}" and it is not a socket file. Please confirm PORT is pointing to valid and un-used socket file path.`,
			);
			expect(server.listening).to.be.false;
			expect(fs.readFileSync(socketPath, 'utf8')).to.equal('data');
		});

		it('sets the mode in UNIX_SOCKET_PERMISSIONS', async () => {
			const socketPath = socketPathInTempDir();
			listenOnSocketFile(newServer(), socketPath, { UNIX_SOCKET_PERMISSIONS: ' 640 ' }, () => undefined);
			expect(fs.statSync(socketPath).mode & 0o777).to.equal(0o640);
		});

		it('fails on a UNIX_SOCKET_PERMISSIONS that is not three octal digits, once listening', () => {
			for (const UNIX_SOCKET_PERMISSIONS of ['999', '0660', '66', 'rw-rw----', '6 6 0']) {
				const socketPath = socketPathInTempDir();
				const server = newServer();
				expect(
					() => listenOnSocketFile(server, socketPath, { UNIX_SOCKET_PERMISSIONS }, () => undefined),
					UNIX_SOCKET_PERMISSIONS,
				).to.throw(/^Invalid UNIX_SOCKET_PERMISSIONS specified$/);
				expect(fs.statSync(socketPath).isSocket()).to.be.true;
			}
			// the file stays behind: nothing removes it when the process ends
			expect(processEventsRegistered()).to.deep.equal([]);
		});

		it('sets the group in UNIX_SOCKET_GROUP', (t) => {
			const ownGroup = ownGroupName();
			if (!ownGroup) {
				t.skip('the primary group of the user is not in /etc/group');
				return;
			}
			const chown = mock.method(fs, 'chownSync');
			const socketPath = socketPathInTempDir();
			listenOnSocketFile(newServer(), socketPath, { UNIX_SOCKET_GROUP: ` ${ownGroup} ` }, () => undefined);
			expect(chown.mock.calls.map((call) => call.arguments)).to.deep.equal([[socketPath, os.userInfo().uid, process.getgid?.()]]);
			expect(fs.statSync(socketPath).gid).to.equal(process.getgid?.());
		});

		it('logs and goes on when the user may not give the socket file its group', (t) => {
			const ownGroup = ownGroupName();
			if (!ownGroup) {
				t.skip('the primary group of the user is not in /etc/group');
				return;
			}
			mock.method(fs, 'chownSync', failWith('EPERM'));
			const consoleError = mock.method(console, 'error', () => undefined);
			const socketPath = socketPathInTempDir();
			listenOnSocketFile(newServer(), socketPath, { UNIX_SOCKET_GROUP: ownGroup }, () => undefined);
			expect(consoleError.mock.calls.map((call) => call.arguments)).to.deep.equal([
				[`Skipping UNIX_SOCKET_GROUP change for "${ownGroup}" because current user lacks permission.`],
			]);
			expect(processEventsRegistered()).to.deep.equal(['exit', 'SIGINT', 'SIGTERM']);
		});

		it('fails on a UNIX_SOCKET_GROUP that does not exist, once the mode is set', () => {
			const socketPath = socketPathInTempDir();
			expect(() =>
				listenOnSocketFile(
					newServer(),
					socketPath,
					{ UNIX_SOCKET_PERMISSIONS: '600', UNIX_SOCKET_GROUP: 'no-such-group-for-test' },
					() => undefined,
				),
			).to.throw(/^Invalid UNIX_SOCKET_GROUP name specified$/);
			expect(fs.statSync(socketPath).mode & 0o777).to.equal(0o600);
			expect(processEventsRegistered()).to.deep.equal([]);
		});

		it('ignores blank UNIX_SOCKET_PERMISSIONS and UNIX_SOCKET_GROUP', () => {
			const socketPath = socketPathInTempDir();
			const chown = mock.method(fs, 'chownSync');
			const chmod = mock.method(fs, 'chmodSync');
			listenOnSocketFile(newServer(), socketPath, { UNIX_SOCKET_PERMISSIONS: ' ', UNIX_SOCKET_GROUP: ' ' }, () => undefined);
			expect(chown.mock.callCount()).to.equal(0);
			expect(chmod.mock.callCount()).to.equal(0);
		});

		it('removes the socket file when the process ends', () => {
			const socketPath = socketPathInTempDir();
			listenOnSocketFile(newServer(), socketPath, {}, () => undefined);
			expect(processEventsRegistered()).to.deep.equal(['exit', 'SIGINT', 'SIGTERM']);
		});
	});

	describe('removeStaleSocketFile', () => {
		it('does nothing when there is no file', () => {
			expect(() => removeStaleSocketFile(socketPathInTempDir())).not.to.throw();
		});

		it('fails on any other error', () => {
			const notADirectory = socketPathInTempDir();
			fs.writeFileSync(notADirectory, '');
			expect(() => removeStaleSocketFile(path.join(notADirectory, 'rc.sock'))).to.throw(/ENOTDIR/);
		});
	});

	describe('removeSocketFileOnExit', () => {
		it('removes the socket file on exit', async () => {
			const socketPath = socketPathInTempDir();
			await leaveStaleSocket(socketPath);
			const processEvents = new EventEmitter();
			removeSocketFileOnExit(socketPath, processEvents);
			processEvents.emit('exit');
			expect(fs.existsSync(socketPath)).to.be.false;
		});

		it('leaves the signals to their own clean-up', async () => {
			const socketPath = socketPathInTempDir();
			await leaveStaleSocket(socketPath);
			const processEvents = new EventEmitter();
			removeSocketFileOnExit(socketPath, processEvents);
			for (const signal of ['SIGINT', 'SIGHUP', 'SIGTERM']) {
				processEvents.emit(signal);
			}
			expect(fs.existsSync(socketPath)).to.be.true;
		});
	});

	describe('removeSocketFile', () => {
		afterEach(() => mock.restoreAll());

		it('ignores a socket file already removed', () => {
			const consoleError = mock.method(console, 'error', () => undefined);
			expect(() => removeSocketFile(socketPathInTempDir())).not.to.throw();
			expect(consoleError.mock.callCount()).to.equal(0);
		});

		it('logs and goes on when the file cannot be removed, so the other exit listeners still run', () => {
			const consoleError = mock.method(console, 'error', () => undefined);
			mock.method(fs, 'unlinkSync', failWith('EACCES'));
			const socketPath = socketPathInTempDir();
			const processEvents = new EventEmitter();
			const nextListener = mock.fn();
			removeSocketFileOnExit(socketPath, processEvents);
			processEvents.on('exit', nextListener);

			expect(() => processEvents.emit('exit')).not.to.throw();
			expect(nextListener.mock.callCount()).to.equal(1);
			expect(consoleError.mock.callCount()).to.equal(1);
			expect(consoleError.mock.calls[0].arguments[0]).to.equal(`Could not remove the socket file at "${socketPath}":`);
			expect(consoleError.mock.calls[0].arguments[1]).to.have.property('code', 'EACCES');
		});
	});
});
