import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const rocketCat = { _id: 'rocket.cat', username: 'rocket.cat' };
const Rooms = { findOneByName: sinon.stub() };
const Users = { findOneById: sinon.stub() };
const sendMessageMock = sinon.stub();
const notifyBugsnagMock = sinon.stub();
const meteorDebugMock = sinon.stub();
const Meteor: { _debug: (...args: unknown[]) => void } = { _debug: meteorDebugMock };
let watchChannel: (value: string) => Promise<void>;

const flush = () => new Promise((resolve) => setImmediate(resolve));
const codeBlock = (text: string) => `\n\`\`\`\n${text}\n\`\`\``;

describe('reportException', () => {
	let reportException: (message: string, error: unknown) => void;

	before(async () => {
		mock.module('@rocket.chat/models', { exports: { Settings: {}, Users, Rooms } });
		mock.module(require.resolve('meteor/meteor'), { exports: { Meteor } });
		mock.module('../../settings', {
			exports: {
				settings: {
					watch: (_id: string, callback: (value: string) => Promise<void>) => {
						watchChannel = callback;
					},
				},
			},
		});
		mock.module('../messages/sendMessage', { exports: { sendMessage: sendMessageMock } });
		mock.module('../bugsnag', { exports: { notifyBugsnag: notifyBugsnagMock } });

		({ reportException } = await import('./reportException'));
		const processOn = mock.method(process, 'on', () => process);
		await import('./RocketChat.ErrorHandler');
		processOn.mock.restore();
	});

	after(() => mock.restoreAll());

	beforeEach(async () => {
		Rooms.findOneByName.reset();
		Rooms.findOneByName.withArgs('errors').resolves({ _id: 'errors-rid', t: 'c' });
		Users.findOneById.reset();
		Users.findOneById.withArgs('rocket.cat').resolves(rocketCat);
		sendMessageMock.reset();
		notifyBugsnagMock.reset();
		meteorDebugMock.reset();
		await watchChannel('#errors');
	});

	// Each test reports its own message: the handler skips a message equal to the last one it posted.
	it('should post the message and the error to the exceptions channel as rocket.cat', async (t) => {
		reportException(t.name, new Error('boom'));
		await flush();

		expect(sendMessageMock.calledOnce).to.be.true;
		expect(sendMessageMock.firstCall.args).to.deep.equal([rocketCat, { msg: t.name + codeBlock('Error: boom') }, { _id: 'errors-rid' }]);
	});

	it('should post a thrown string as it is', async (t) => {
		reportException(t.name, 'connection lost');
		await flush();

		expect(sendMessageMock.firstCall.args[1]).to.deep.equal({ msg: t.name + codeBlock('connection lost') });
	});

	it('should post only the message for any other thrown value, even one that cannot be serialized', async (t) => {
		const circular: Record<string, unknown> = {};
		circular.self = circular;

		reportException(t.name, circular);
		await flush();

		expect(sendMessageMock.firstCall.args[1]).to.deep.equal({ msg: t.name });
	});

	it('should post the same message only once in a row', async (t) => {
		reportException(t.name, new Error('first'));
		await flush();
		reportException(t.name, new Error('second'));
		await flush();

		expect(sendMessageMock.calledOnce).to.be.true;
	});

	it('should post nothing when no exceptions channel is set', async (t) => {
		await watchChannel('');

		reportException(t.name, new Error('boom'));
		await flush();

		expect(sendMessageMock.called).to.be.false;
	});

	it('should post nothing when the exceptions channel is a direct message', async (t) => {
		Rooms.findOneByName.withArgs('errors').resolves({ _id: 'dm-rid', t: 'd' });
		await watchChannel('errors');

		reportException(t.name, new Error('boom'));
		await flush();

		expect(sendMessageMock.called).to.be.false;
	});

	it('should notify Bugsnag with the message and the error', (t) => {
		const err = new Error('boom');

		reportException(t.name, err);

		expect(notifyBugsnagMock.calledOnceWithExactly(t.name, err)).to.be.true;
	});

	it("should report Meteor's own errors to the channel and Bugsnag and still log them", async (t) => {
		const err = new Error('oplog failure');

		Meteor._debug(t.name, err, 'extra');
		await flush();

		expect(sendMessageMock.firstCall.args[1]).to.deep.equal({ msg: t.name + codeBlock('Error: oplog failure') });
		expect(notifyBugsnagMock.calledOnceWithExactly(t.name, err)).to.be.true;
		expect(meteorDebugMock.calledOnceWithExactly(t.name, err, 'extra')).to.be.true;
	});
});
