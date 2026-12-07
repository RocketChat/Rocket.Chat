import { EventEmitter } from 'node:events';
import { describe, it, mock } from 'node:test';

import { expect } from 'chai';

import { removeSocketFileOnSignals } from './removeSocketFileOnSignals';

describe('removeSocketFileOnSignals', () => {
	for (const [signal, exitCode] of [['SIGINT', 130], ['SIGTERM', 143]] as const) {
		it(`removes the socket file before exiting on ${signal}`, () => {
			const removeSocketFile = mock.fn();
			const processEvents = new EventEmitter();
			const exit = mock.fn((code: number) => {
				expect(removeSocketFile.mock.callCount()).to.equal(1);
				expect(code).to.equal(exitCode);
			});
			removeSocketFileOnSignals(removeSocketFile, processEvents, exit);
			processEvents.emit(signal);
			expect(exit.mock.callCount()).to.equal(1);
		});
	}

	it('lets an existing one-shot signal handler finish shutdown', async () => {
		const processEvents = new EventEmitter();
		const removeSocketFile = mock.fn();
		const exit = mock.fn();
		const shutdown = new Promise<void>((resolve) => {
			processEvents.once('SIGTERM', () => {
				setImmediate(resolve);
			});
		});

		removeSocketFileOnSignals(removeSocketFile, processEvents, exit);
		processEvents.emit('SIGTERM');
		await shutdown;

		expect(removeSocketFile.mock.callCount()).to.equal(1);
		expect(exit.mock.callCount()).to.equal(0);
	});

	it('keeps the socket file on SIGHUP, after which the server keeps running', () => {
		const removeSocketFile = mock.fn();
		const processEvents = new EventEmitter();
		removeSocketFileOnSignals(removeSocketFile, processEvents);
		processEvents.emit('SIGHUP');
		expect(removeSocketFile.mock.callCount()).to.equal(0);
	});

	it('leaves the exit to the general clean-up', () => {
		const removeSocketFile = mock.fn();
		const processEvents = new EventEmitter();
		removeSocketFileOnSignals(removeSocketFile, processEvents);
		processEvents.emit('exit');
		expect(removeSocketFile.mock.callCount()).to.equal(0);
	});
});
