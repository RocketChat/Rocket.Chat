import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const rocketCat = { _id: 'rocket.cat', username: 'rocket.cat' };
const Rooms = { findOneByName: sinon.stub() };
const Users = { findOneById: sinon.stub() };
const sendMessageMock = sinon.stub();
const notifyBugsnagMock = sinon.stub();
let watchChannel: (value: string) => Promise<void>;

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('reportException', () => {
	let reportException: (message: string, error: unknown) => void;

	before(async () => {
		mock.module('@rocket.chat/models', { exports: { Settings: {}, Users, Rooms } });
		mock.module(require.resolve('meteor/meteor'), { exports: { Meteor: { _debug: sinon.stub() } } });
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

		const processOn = mock.method(process, 'on', () => process);
		({ reportException } = await import('./RocketChat.ErrorHandler'));
		processOn.mock.restore();
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		Rooms.findOneByName.reset();
		Users.findOneById.reset();
		Users.findOneById.withArgs('rocket.cat').resolves(rocketCat);
		sendMessageMock.reset();
		notifyBugsnagMock.reset();
	});

	it('should post the message and the error to the exceptions channel as rocket.cat', async () => {
		Rooms.findOneByName.withArgs('errors').resolves({ _id: 'errors-rid', t: 'c' });
		await watchChannel('#errors');
		const err = new Error('boom');

		reportException('Exception while invoking method loadHistory', err);
		await flush();

		expect(sendMessageMock.calledOnce).to.be.true;
		expect(sendMessageMock.firstCall.args).to.deep.equal([
			rocketCat,
			{ msg: 'Exception while invoking method loadHistory\n```\nError: boom\n```' },
			{ _id: 'errors-rid' },
		]);
	});

	it('should post a thrown value that is not an error as JSON', async () => {
		Rooms.findOneByName.withArgs('errors').resolves({ _id: 'errors-rid', t: 'c' });
		await watchChannel('errors');

		reportException('Exception while invoking method saveSettings', { reason: 'unexpected' });
		await flush();

		expect(sendMessageMock.calledOnce).to.be.true;
		expect(sendMessageMock.firstCall.args[1]).to.deep.equal({
			msg: 'Exception while invoking method saveSettings\n```\n{"reason":"unexpected"}\n```',
		});
	});

	it('should post the same message only once in a row', async () => {
		Rooms.findOneByName.withArgs('errors').resolves({ _id: 'errors-rid', t: 'p' });
		await watchChannel('errors');

		reportException('Exception while invoking method getRoomRoles', new Error('first'));
		await flush();
		reportException('Exception while invoking method getRoomRoles', new Error('second'));
		await flush();

		expect(sendMessageMock.calledOnce).to.be.true;
	});

	it('should post nothing when no exceptions channel is set', async () => {
		await watchChannel('');

		reportException('Exception while invoking method loadHistory', new Error('boom'));
		await flush();

		expect(sendMessageMock.called).to.be.false;
	});

	it('should post nothing when the exceptions channel is a direct message', async () => {
		Rooms.findOneByName.withArgs('errors').resolves({ _id: 'dm-rid', t: 'd' });
		await watchChannel('errors');

		reportException('Exception while invoking method loadHistory', new Error('boom'));
		await flush();

		expect(sendMessageMock.called).to.be.false;
	});

	it('should notify Bugsnag with the message and the error', async () => {
		await watchChannel('');
		const err = new Error('boom');

		reportException('Exception while invoking method loadHistory', err);

		expect(notifyBugsnagMock.calledOnceWithExactly('Exception while invoking method loadHistory', err)).to.be.true;
	});
});
