import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const sandbox = sinon.createSandbox();

const settingsGetMock = sandbox.stub();
const initMock = sandbox.stub();
const stopMock = sandbox.stub();
const removeMock = sandbox.stub();
const waitForPendingUpdatesMock = sandbox.stub();
const BridgeMock = sandbox.stub().callsFake(function (this: {
	init: typeof initMock;
	stop: typeof stopMock;
	remove: typeof removeMock;
	waitForPendingUpdates: typeof waitForPendingUpdatesMock;
}) {
	this.init = initMock;
	this.stop = stopMock;
	this.remove = removeMock;
	this.waitForPendingUpdates = waitForPendingUpdatesMock;
});

let startIrcBridge: typeof import('./startIrcBridge').startIrcBridge;
let stopIrcBridge: typeof import('./startIrcBridge').stopIrcBridge;

const settingValues: Record<string, unknown> = {
	IRC_Protocol: 'RFC2813',
	IRC_Host: 'irc.example.com',
	IRC_Port: 6667,
	IRC_Name: 'irc.rocket.chat',
	IRC_Description: 'Rocket.Chat IRC bridge',
	IRC_Local_Password: 'local-password',
	IRC_Peer_Password: 'peer-password',
};

describe('startIrcBridge', () => {
	before(async () => {
		mock.module('./irc-bridge', { exports: { default: { __esModule: true, default: BridgeMock } } });
		mock.module('../../settings/cached', { exports: { settings: { get: settingsGetMock } } });
		({ startIrcBridge, stopIrcBridge } = await import('./startIrcBridge'));
	});

	after(() => mock.restoreAll());

	beforeEach(async () => {
		await stopIrcBridge();
		sandbox.resetHistory();
		initMock.resolves();
		waitForPendingUpdatesMock.resolves();
		settingsGetMock.callsFake((id: string) => settingValues[id]);
	});

	it('should build the bridge config from the IRC settings', async () => {
		await startIrcBridge();

		expect(BridgeMock.calledOnce).to.be.true;
		expect(BridgeMock.calledWithNew()).to.be.true;
		expect(BridgeMock.firstCall.args[0]).to.deep.equal({
			server: {
				protocol: 'RFC2813',
				host: 'irc.example.com',
				port: 6667,
				name: 'irc.rocket.chat',
				description: 'Rocket.Chat IRC bridge',
			},
			passwords: {
				local: 'local-password',
				peer: 'peer-password',
			},
		});
	});

	it('should wait for the bridge to initialize', async () => {
		let resolveInit: () => void = () => undefined;
		initMock.returns(
			new Promise<void>((resolve) => {
				resolveInit = resolve;
			}),
		);

		let started = false;
		const starting = startIrcBridge().then(() => {
			started = true;
		});

		await new Promise((resolve) => setImmediate(resolve));
		expect(initMock.calledOnce).to.be.true;
		expect(started).to.be.false;

		resolveInit();
		await starting;
		expect(started).to.be.true;
	});

	it('should stop and remove the previous bridge when starting a new one', async () => {
		await startIrcBridge();
		stopMock.resetHistory();
		removeMock.resetHistory();

		await startIrcBridge();

		expect(stopMock.calledOnce).to.be.true;
		expect(removeMock.calledOnce).to.be.true;
		expect(waitForPendingUpdatesMock.calledOnce).to.be.true;
		expect(stopMock.calledBefore(removeMock)).to.be.true;
	});

	it('should serialize concurrent starts and await pending updates before initializing the replacement', async () => {
		let resolveFirstInit: () => void = () => undefined;
		initMock.onFirstCall().returns(
			new Promise<void>((resolve) => {
				resolveFirstInit = resolve;
			}),
		);
		initMock.onSecondCall().resolves();

		const firstStart = startIrcBridge();
		await new Promise((resolve) => setImmediate(resolve));
		expect(BridgeMock.calledOnce).to.be.true;

		const secondStart = startIrcBridge();
		await new Promise((resolve) => setImmediate(resolve));
		expect(BridgeMock.calledOnce).to.be.true;

		resolveFirstInit();
		await Promise.all([firstStart, secondStart]);

		expect(BridgeMock.calledTwice).to.be.true;
		expect(stopMock.called).to.be.true;
		expect(removeMock.called).to.be.true;
		expect(waitForPendingUpdatesMock.calledOnce).to.be.true;
	});

	it('should invalidate queued start requests when stopIrcBridge is called', async () => {
		let resolveFirstInit: () => void = () => undefined;
		initMock.onFirstCall().returns(
			new Promise<void>((resolve) => {
				resolveFirstInit = resolve;
			}),
		);

		const firstStart = startIrcBridge();
		await new Promise((resolve) => setImmediate(resolve));
		expect(BridgeMock.calledOnce).to.be.true;

		const queuedStart = startIrcBridge();
		await stopIrcBridge();

		resolveFirstInit();
		await Promise.all([firstStart, queuedStart]);

		expect(BridgeMock.calledOnce).to.be.true;
	});

	it('should ignore stale resetTime before incrementing generation or detaching current bridge, while allowing newer resets', async () => {
		const t1 = new Date(1_000_000);
		const t2 = new Date(2_000_000);
		const t3 = new Date(3_000_000);

		let resolveFirst!: () => void;
		initMock.onFirstCall().returns(
			new Promise<void>((resolve) => {
				resolveFirst = resolve;
			}),
		);

		const startingT2 = startIrcBridge({ resetTime: t2 });
		await new Promise((resolve) => setImmediate(resolve));
		expect(BridgeMock.calledOnce).to.be.true;

		// Stale resetTime (< t2) while t2 is still initializing must not increment generation or detach t2
		await startIrcBridge({ resetTime: t1 });
		expect(stopMock.called).to.be.false;
		expect(removeMock.called).to.be.false;
		expect(BridgeMock.calledOnce).to.be.true;

		resolveFirst();
		await startingT2;
		expect(initMock.calledOnceWithExactly({ resetTime: t2 })).to.be.true;

		// Stale resetTime (< t2) after t2 completed must also return without detaching current bridge
		stopMock.resetHistory();
		removeMock.resetHistory();
		BridgeMock.resetHistory();
		initMock.resetHistory();
		await startIrcBridge({ resetTime: t1 });
		expect(stopMock.called).to.be.false;
		expect(removeMock.called).to.be.false;
		expect(BridgeMock.called).to.be.false;

		// Newer resetTime (>= t2) must replace the active bridge normally
		await startIrcBridge({ resetTime: t3 });
		expect(stopMock.calledOnce).to.be.true;
		expect(removeMock.calledOnce).to.be.true;
		expect(BridgeMock.calledOnce).to.be.true;
		expect(initMock.calledOnceWithExactly({ resetTime: t3 })).to.be.true;
	});
});
