import { describe, it } from 'node:test';

import type { IRoomNativeFederated } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { matrixDeviceId } from '../../../server/lib/messages/matrixDeviceId';
import {
	canManageMatrixKeys,
	isCurrentMatrixShare,
	isMatrixDeviceRequest,
	isMatrixResetRequest,
	matrixAudience,
	matrixDeviceOwner,
	permittedMatrixOperation,
	resolveMatrixDeviceRoom,
} from './matrixDeviceRoom';

const me = '@me:rc1';
const peer = '@other:hs1';
const revision = '1'.repeat(64);
const encryption = { algorithm: 'm.megolm.v1.aes-sha2', rotation_period_msgs: 20, rotation_period_ms: 60000 };
const event = (eventId: string, content: object) => ({ eventId, getContent: () => content });

function state() {
	return new Map([
		['m.room.create:', event('$create', {})],
		['m.room.join_rules:', event('$rules', { join_rule: 'invite' })],
		['m.room.encryption:', event('$encrypted', encryption)],
		['m.room.history_visibility:', event('$shared', { history_visibility: 'shared' })],
		[`m.room.member:${me}`, event('$me', { membership: 'join' })],
		[`m.room.member:${peer}`, event('$peer', { membership: 'join' })],
		['m.room.member:@former:hs1', event('$former', { membership: 'leave' })],
	]);
}

describe('Matrix device operation scope', () => {
	it('accepts account operations only without a room, with no caller-supplied owner', () => {
		for (const op of [
			'upload',
			'sync',
			'signing',
			'signatures',
			'devices',
			'renameDevice',
			'revoke',
			'setupRecovery',
			'getRecovery',
			'getDehydratedDevice',
			'putDehydratedDevice',
			'dehydratedEvents',
			'recover',
			'backupKeys',
			'restoreKeys',
			'backupStatus',
			'beginRotation',
			'stageKeys',
			'readStage',
			'commitRotation',
			'cancelRotation',
			'restoreSession',
			'controlSend',
			'controlSync',
			'controlAck',
			'trustQuery',
			'trustSign',
		]) {
			const request = { deviceId: 'RC1', body: {}, op };
			expect(isMatrixDeviceRequest(request), op).to.equal(true);
			expect(isMatrixDeviceRequest({ ...request, userId: peer }), op).to.equal(false);
			expect(permittedMatrixOperation(op, undefined), op).to.equal(true);
			expect(permittedMatrixOperation(op, 'room'), op).to.equal(false);
		}
	});

	it('refuses reset and obsolete secret transfers on both ordinary paths', () => {
		for (const op of ['resetIdentity', 'rotateRecovery', 'transfer', 'receiveTransfer', 'ackTransfer']) {
			for (const rid of [undefined, 'room']) {
				expect(isMatrixDeviceRequest({ deviceId: 'RC1', body: {}, op, rid }), op).to.equal(false);
				expect(permittedMatrixOperation(op, rid), op).to.equal(false);
			}
		}
	});

	it('binds the actor to the authenticated login and local username', () => {
		const deviceId = matrixDeviceId('first');
		expect(matrixDeviceOwner('me', 'rc1', deviceId, deviceId)).to.equal(me);
		expect(matrixDeviceOwner('me', 'rc1', matrixDeviceId('second'), deviceId)).to.equal(undefined);
		expect(matrixDeviceOwner('me', 'rc1', undefined, deviceId)).to.equal(undefined);
		expect(matrixDeviceOwner('me', '', deviceId, deviceId)).to.equal(undefined);
		for (const name of ['', '@other', 'other:hs1']) {
			expect(matrixDeviceOwner(name, 'rc1', deviceId, deviceId)).to.equal(undefined);
		}
	});

	it('accepts a reset envelope with no operation, room or owner override', () => {
		const signing = { master_key: {}, self_signing_key: {}, user_signing_key: {} };
		const body = { previousMaster: 'prior', signing, signatures: { [me]: {} } };
		const reset = { deviceId: 'RC1', body };
		expect(isMatrixResetRequest(reset)).to.equal(true);
		for (const override of [{ userId: peer }, { op: 'resetIdentity' }, { rid: 'room' }, { deviceId: '' }]) {
			expect(isMatrixResetRequest({ ...reset, ...override })).to.equal(false);
		}
		for (const override of [{ previousMaster: '' }, { signing: {} }, { signatures: {} }, { userId: peer }, { op: 'upload' }]) {
			expect(isMatrixResetRequest({ ...reset, body: { ...body, ...override } })).to.equal(false);
		}
	});

	it('requires an enrolled device and a checked, enabled second factor for every reset', () => {
		for (const status of ['active', 'pending', 'unknown', 'revoked']) {
			expect(canManageMatrixKeys(status, 'resetIdentity')).to.equal(false);
			expect(canManageMatrixKeys(status, 'resetIdentity', { enabled: true, checked: false })).to.equal(false);
			expect(canManageMatrixKeys(status, 'resetIdentity', { enabled: false, checked: true })).to.equal(false);
			expect(canManageMatrixKeys(status, 'resetIdentity', { enabled: true, checked: true })).to.equal(
				status === 'active' || status === 'pending',
			);
		}
	});

	it('allows pending verification and recovery but reserves trust and history access for active devices', () => {
		for (const op of ['upload', 'devices', 'getRecovery', 'recover', 'controlSend', 'controlSync', 'controlAck']) {
			expect(canManageMatrixKeys('pending', op), op).to.equal(true);
			expect(canManageMatrixKeys('unknown', op), op).to.equal(op === 'upload');
			expect(canManageMatrixKeys('revoked', op), op).to.equal(false);
		}
		for (const op of [
			'query',
			'claim',
			'signatures',
			'renameDevice',
			'revoke',
			'backupStatus',
			'beginRotation',
			'stageKeys',
			'readStage',
			'commitRotation',
			'cancelRotation',
			'restoreKeys',
			'restoreSession',
			'trustQuery',
			'trustSign',
			'getDehydratedDevice',
			'putDehydratedDevice',
			'dehydratedEvents',
		]) {
			expect(canManageMatrixKeys('active', op), op).to.equal(true);
			expect(canManageMatrixKeys('pending', op), op).to.equal(false);
			expect(canManageMatrixKeys('unknown', op), op).to.equal(false);
			expect(canManageMatrixKeys('revoked', op), op).to.equal(false);
		}
	});

	it('only grants account sync to active devices', () => {
		for (const status of ['active', 'pending', 'unknown', 'revoked']) {
			expect(canManageMatrixKeys(status, 'sync'), status).to.equal(status === 'active');
		}
	});

	it('allows account key operations but not roomless delivery', () => {
		for (const op of ['query', 'claim', 'info']) {
			expect(permittedMatrixOperation(op, undefined)).to.equal(true);
			expect(permittedMatrixOperation(op, 'room')).to.equal(true);
		}
		for (const op of ['send', 'readInfo', 'delivery', 'historyAbsences', 'quote', 'verificationEvents', 'verificationSend']) {
			expect(permittedMatrixOperation(op, undefined)).to.equal(false);
			expect(permittedMatrixOperation(op, 'room')).to.equal(true);
		}
	});
});

for (const t of ['d', 'p'] as const) {
	describe(`Matrix ${t} audience`, () => {
		const roomId = '!room:hs1';
		const room = { t, federated: true, usersCount: 2, federation: { mrid: roomId, encryption } } as IRoomNativeFederated;

		it('requires joined encrypted state and an audience for outgoing DM media', () => {
			for (const op of ['uploadMedia', 'downloadMedia']) {
				const body = op === 'uploadMedia' ? { data: 'AQ==' } : { url: 'mxc://hs1/media' };
				expect(isMatrixDeviceRequest({ rid: 'room', deviceId: 'RC1', body, op })).to.equal(false);
				expect(permittedMatrixOperation(op, 'room')).to.equal(false);
				expect(resolveMatrixDeviceRoom(me, room, state(), op)?.peers).to.deep.equal([me, peer]);
				const clear = state();
				clear.delete('m.room.encryption:');
				expect(resolveMatrixDeviceRoom(me, room, clear, op)).to.equal(undefined);
				expect(
					resolveMatrixDeviceRoom(me, room, state().set(`m.room.member:${me}`, event('$leave', { membership: 'leave' })), op),
				).to.equal(undefined);
			}
			const alone = state();
			alone.delete(`m.room.member:${peer}`);
			expect(Boolean(resolveMatrixDeviceRoom(me, room, alone, 'uploadMedia'))).to.equal(t === 'p');
			expect(resolveMatrixDeviceRoom(me, room, alone, 'downloadMedia')?.peers).to.deep.equal([me]);
		});

		it('describes a room without encryption whatever its size, and only through a full check', () => {
			const clear = state().set('m.room.member:@third:hs3', event('$third', { membership: 'join' }));
			clear.delete('m.room.encryption:');
			const group = { ...room, usersCount: 3, federation: { mrid: roomId } } as IRoomNativeFederated;
			expect(resolveMatrixDeviceRoom(me, group, clear, 'info')).to.deep.include({ encryption: null, peers: [me, peer, '@third:hs3'] });
			for (const op of ['readInfo', 'send', 'uploadMedia']) expect(resolveMatrixDeviceRoom(me, group, clear, op)).to.equal(undefined);
			if (t === 'd') {
				const encrypted = state().set('m.room.member:@third:hs3', event('$third', { membership: 'join' }));
				expect(resolveMatrixDeviceRoom(me, group, encrypted, 'info')).to.equal(undefined);
			}
		});

		it('binds the room and device revision but ignores state insertion order and unrelated changes', () => {
			const current = state();
			const audience = matrixAudience(roomId, current, revision);
			expect(audience).to.match(/^[a-f0-9]{64}$/);
			current.set('m.room.topic:', event('$topic', { topic: 'new' }));
			expect(matrixAudience(roomId, new Map([...current].reverse()), revision)).to.equal(audience);
			expect(matrixAudience('!other:hs1', current, revision)).not.to.equal(audience);
			expect(matrixAudience(roomId, current, '2'.repeat(64))).not.to.equal(audience);
		});

		it('rotates on invites and missed rejoin, reinvite/leave, history and encryption transitions with unchanged final values', () => {
			const initial = matrixAudience(roomId, state(), revision);
			for (const [key, change] of [
				[`m.room.member:${peer}`, event('$rejoined', { membership: 'join' })],
				['m.room.member:@former:hs1', event('$invite', { membership: 'invite' })],
				['m.room.member:@former:hs1', event('$leftAgain', { membership: 'leave' })],
				['m.room.history_visibility:', event('$sharedAgain', { history_visibility: 'shared' })],
				['m.room.history_visibility:', event('$shared', { history_visibility: 'joined' })],
				['m.room.encryption:', event('$reconfigured', encryption)],
				['m.room.encryption:', event('$encrypted', { ...encryption, rotation_period_msgs: 1 })],
				['m.room.encryption:', event('$encrypted', { ...encryption, rotation_period_ms: 30000 })],
			] as const) {
				const current = state().set(key, change);
				expect(resolveMatrixDeviceRoom(me, room, current, 'send')?.peers).to.deep.equal([me, peer]);
				expect(matrixAudience(roomId, current, revision), key).not.to.equal(initial);
			}
		});

		it('rejects a delayed key share after a rejoin, room switch or loss of the original audience', () => {
			const audience = matrixAudience(roomId, state(), revision);
			const share = { revision, audience };
			expect(isCurrentMatrixShare(roomId, state(), share)).to.equal(true);
			expect(isCurrentMatrixShare(roomId, state(), { revision })).to.equal(false);
			expect(isCurrentMatrixShare('!switched:hs1', state(), share)).to.equal(false);
			const changed = state().set(`m.room.member:${peer}`, event('$rejoined', { membership: 'join' }));
			expect(isCurrentMatrixShare(roomId, changed, share)).to.equal(false);
		});

		it('never widens key recipients beyond joined users and refuses malformed history state', () => {
			const key = 'm.room.history_visibility:';
			const invited = state().set('m.room.member:@invitee:hs1', event('$invite', { membership: 'invite' }));
			invited.delete(key);
			expect(resolveMatrixDeviceRoom(me, room, invited, 'send')?.peers).to.deep.equal([me, peer]);
			for (const history_visibility of ['invited', 'shared', 'joined', 'world_readable']) {
				invited.set(key, event('$policy', { history_visibility }));
				expect(resolveMatrixDeviceRoom(me, room, invited, 'send')?.peers).to.deep.equal([me, peer]);
			}
			for (const policy of [{}, { history_visibility: 'unknown' }, { history_visibility: ['joined'] }]) {
				invited.set(key, event('$policy', policy));
				for (const op of ['info', 'send']) expect(resolveMatrixDeviceRoom(me, room, invited, op)).to.equal(undefined);
			}
		});

		it('rejects encrypted state without reliable event IDs, including non-joined members', () => {
			for (const [key, value] of state()) {
				if (key === 'm.room.create:' || key === 'm.room.join_rules:') continue;
				const current = state().set(key, event('', value.getContent()));
				for (const op of ['info', 'send']) expect(resolveMatrixDeviceRoom(me, room, current, op), key).to.equal(undefined);
			}
		});
	});
}
