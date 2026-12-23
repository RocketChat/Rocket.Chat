import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IRoom } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

import type { prepareCreateRoomCallback } from '../callbacks/beforeCreateRoomCallback';

describe('Room creation encryption', () => {
	const get = sinon.stub();
	let prepare: typeof prepareCreateRoomCallback;

	before(async () => {
		mock.module('../../settings', { exports: { settings: { get } } });
		// Isolate hook registration and settings to this suite.
		({ prepareCreateRoomCallback: prepare } = await import('../callbacks/beforeCreateRoomCallback'));
		await import('./beforeCreateRoom');
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		get.reset();
		get.withArgs('Federation_Service_Enabled').returns(true);
		get.withArgs('Federation_Service_Join_Encrypted_Rooms').returns(true);
		get.withArgs('E2E_Enable').returns(true);
		get.withArgs('E2E_Force_Encryption_For_Private_Rooms').returns(true);
	});

	[true, false].forEach((nativeEnabled) => {
		it(`requests Megolm without native encryption when native encryption is ${nativeEnabled ? 'enabled' : 'disabled'}`, async () => {
			get.withArgs('E2E_Enable').returns(nativeEnabled);
			const extraData: Partial<IRoom> = { federated: true, encrypted: true };
			await prepare.run({ type: 'p', extraData });
			expect(extraData.federation).to.deep.equal({ version: 1, encryption: { algorithm: 'm.megolm.v1.aes-sha2' } });
			expect(extraData.encrypted).to.equal(false);
		});
	});

	['Federation_Service_Enabled', 'Federation_Service_Join_Encrypted_Rooms'].forEach((setting) => {
		it(`refuses encrypted creation rather than creating a clear room when ${setting} is off`, async () => {
			get.withArgs(setting).returns(false);
			await expect(prepare.run({ type: 'p', extraData: { federated: true, encrypted: true } })).to.be.rejectedWith('error-not-allowed');
		});
	});

	it('refuses public Matrix encryption', async () => {
		await expect(prepare.run({ type: 'c', extraData: { federated: true, encrypted: true } })).to.be.rejectedWith('error-not-allowed');
	});

	it('does not accept an encrypted channel with both federation providers', async () => {
		const extraData = { federated: true, xmppFederated: true, encrypted: true };
		await expect(prepare.run({ type: 'p', extraData })).to.be.rejectedWith('error-not-allowed');
	});

	it('keeps remote encryption state, including rotation settings, when projecting a Matrix room', async () => {
		const federation = {
			version: 1,
			mrid: '!remote:example.org',
			origin: 'example.org',
			encryption: { algorithm: 'm.megolm.v1.aes-sha2', rotation_period_msgs: 25 },
		};
		const extraData: Partial<IRoom> = { federated: true, federation };
		await prepare.run({ type: 'p', extraData });
		expect(extraData.federation).to.deep.equal(federation);
		expect(extraData.encrypted).not.to.equal(true);
	});

	it('applies forced native encryption only to local private rooms', async () => {
		const native: Partial<IRoom> = {};
		const matrix: Partial<IRoom> = { federated: true, encrypted: false };
		const xmpp = { xmppFederated: true, encrypted: false };
		for (const extraData of [native, matrix, xmpp]) {
			await prepare.run({ type: 'p', extraData });
		}
		expect(native).to.deep.equal({ encrypted: true });
		expect(matrix).to.deep.equal({ federated: true, encrypted: false });
		expect(xmpp).to.deep.equal({ xmppFederated: true, encrypted: false });
	});
});
