import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const sandbox = sinon.createSandbox();

const settingsGetMock = sandbox.stub();
const initMock = sandbox.stub();
const stopMock = sandbox.stub();
const removeMock = sandbox.stub();
const BridgeMock = sandbox.stub().callsFake(function (this: { init: typeof initMock; stop: typeof stopMock; remove: typeof removeMock }) {
	this.init = initMock;
	this.stop = stopMock;
	this.remove = removeMock;
});

let startIrcBridge: typeof import('./startIrcBridge').startIrcBridge;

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
		({ startIrcBridge } = await import('./startIrcBridge'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		sandbox.resetHistory();
		initMock.resolves();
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
		expect(stopMock.calledBefore(removeMock)).to.be.true;
	});
});
