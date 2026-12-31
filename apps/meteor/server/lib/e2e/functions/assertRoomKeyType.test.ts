import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

type Case = { name: string; newKey: string; currentKey?: string; missing?: number; enabled?: boolean };

const findOneById = sinon.stub();
const findByRoomIdExceptBanned = sinon.stub();
const countActiveByIdsWithoutE2EKeyType = sinon.stub();
const getSetting = sinon.stub();

let assertRoomKeyType: typeof import('./assertRoomKeyType').assertRoomKeyType;

describe('assertRoomKeyType', () => {
	before(async () => {
		mock.module('../../../settings', { exports: { settings: { get: getSetting } } });
		({ assertRoomKeyType } = await import('./assertRoomKeyType'));
		mockModel('Rooms', { findOneById });
		mockModel('Subscriptions', { findByRoomIdExceptBanned });
		mockModel('Users', { countActiveByIdsWithoutE2EKeyType });
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		[findOneById, findByRoomIdExceptBanned, countActiveByIdsWithoutE2EKeyType, getSetting].forEach((stub) => stub.reset());
		findByRoomIdExceptBanned.returns({ toArray: async () => [{ u: { _id: 'ana' } }, { u: { _id: 'carla' } }] });
	});

	const RSA = 'key-id';
	const ML_KEM = 'mlkem1024.key-id';

	const check = ({ newKey, currentKey, missing = 0, enabled = true }: Case) => {
		countActiveByIdsWithoutE2EKeyType.withArgs(['ana', 'carla'], 'mlkem1024').resolves(missing);
		getSetting.withArgs('E2E_Enable_Post_Quantum').returns(enabled);
		return assertRoomKeyType('room', newKey, currentKey);
	};

	const accepted: Case[] = [
		{ name: 'a new ML-KEM key that every member can open', newKey: ML_KEM },
		{ name: 'a new RSA key', newKey: RSA, missing: 1 },
		{ name: 'a change from RSA to ML-KEM that every member can open', newKey: ML_KEM, currentKey: RSA },
		{ name: 'another ML-KEM key, even if a member cannot open it', newKey: ML_KEM, currentKey: ML_KEM, missing: 1 },
		{ name: 'a change from ML-KEM to RSA when the setting is off', newKey: RSA, currentKey: ML_KEM, enabled: false },
	];
	accepted.forEach((testCase) =>
		it(`accepts ${testCase.name}`, async () => {
			await expect(check(testCase)).to.be.fulfilled;
		}),
	);

	const refused: Case[] = [
		{ name: 'a new ML-KEM key that a member cannot open', newKey: ML_KEM, missing: 1 },
		{ name: 'a change from RSA to ML-KEM that a member cannot open', newKey: ML_KEM, currentKey: RSA, missing: 1 },
		{ name: 'a change from ML-KEM to RSA', newKey: RSA, currentKey: ML_KEM },
	];
	refused.forEach((testCase) =>
		it(`refuses ${testCase.name}`, async () => {
			await expect(check(testCase)).to.be.rejected.and.eventually.have.property('error', 'error-room-key-type-not-allowed');
		}),
	);

	it('counts the members of a direct room whose subscriptions are not created yet', async () => {
		findOneById.withArgs('room').resolves({ _id: 'room', uids: ['ana', 'carla'] });
		findByRoomIdExceptBanned.returns({ toArray: async () => [{ u: { _id: 'ana' } }] });

		await expect(check({ name: '', newKey: ML_KEM, missing: 1 })).to.be.rejected;
	});
});
