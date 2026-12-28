import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { Session } from '@rocket.chat/ddp-server';
import { expect } from 'chai';
import sinon from 'sinon';

const reportException = sinon.stub();

const CLOSED = 3;

const makeSession = (readyState: number) => {
	const closeCallbacks: (() => void)[] = [];
	return {
		session: {
			ws: { readyState, CLOSED, close: sinon.stub() },
			connection: { id: 'connection-id', httpHeaders: {}, onClose: (fn: () => void) => closeCallbacks.push(fn) },
		} as unknown as Session,
		close: () => closeCallbacks.forEach((fn) => fn()),
	};
};

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('getMeteorConnection', () => {
	let getMeteorConnection: typeof import('./meteorConnection').getMeteorConnection;

	before(async () => {
		mock.module(require.resolve('meteor/meteor'), { exports: { Meteor: {} } });
		mock.module('./sessions', { exports: { connectionTokens: {} } });
		mock.module('../logger/system', { exports: { SystemLogger: { error: sinon.stub() } } });
		mock.module('../error-handler/reportException', { exports: { reportException } });
		({ getMeteorConnection } = await import('./meteorConnection'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => reportException.reset());

	it('runs every onClose callback and reports the ones that throw or reject', async () => {
		const { session, close } = makeSession(1);
		const thrown = new Error('thrown');
		const rejected = new Error('rejected');
		const last = sinon.stub();
		const connection = getMeteorConnection(session);
		connection.onClose(() => {
			throw thrown;
		});
		connection.onClose(() => Promise.reject(rejected));
		connection.onClose(last);

		close();
		await flush();

		expect(reportException.args.map(([, error]) => error)).to.deep.equal([thrown, rejected]);
		expect(last.calledOnce).to.be.true;
	});

	it('still runs a callback registered after the close', async () => {
		const callback = sinon.stub();

		getMeteorConnection(makeSession(CLOSED).session).onClose(callback);
		expect(callback.called).to.be.false;
		await flush();

		expect(callback.calledOnce).to.be.true;
	});
});
