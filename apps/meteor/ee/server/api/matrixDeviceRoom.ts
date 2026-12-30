import { createHash } from 'node:crypto';

import type { IRoomNativeFederated } from '@rocket.chat/core-typings';
import { ROOM_ID_REGEX, USERNAME_REGEX } from '@rocket.chat/federation-sdk';
import {
	ajv,
	type MatrixAccountOperations,
	type MatrixDeviceRequest,
	type MatrixOperations,
	type MatrixRoomOperations,
} from '@rocket.chat/rest-typings';

type State = ReadonlyMap<string, { readonly eventId: string; getContent(): object }>;

const memberPrefix = 'm.room.member:';
const megolm = 'm.megolm.v1.aes-sha2';
const encryptionKey = 'm.room.encryption:';
const historyKey = 'm.room.history_visibility:';
const historyPolicies = ['joined', 'invited', 'shared', 'world_readable'];

type Shared = keyof MatrixAccountOperations & keyof MatrixRoomOperations;
const sharedOperations: Shared[] = ['info', 'query', 'claim'];
const roomOperations: Exclude<keyof MatrixRoomOperations, Shared>[] = [
	'send',
	'readInfo',
	'delivery',
	'historyAbsences',
	'quote',
	'verificationEvents',
	'verificationSend',
];
const pendingOperations: Exclude<keyof MatrixAccountOperations, Shared>[] = [
	'upload',
	'devices',
	'getRecovery',
	'recover',
	'controlSend',
	'controlSync',
	'controlAck',
];
const accountOperations: Exclude<keyof MatrixAccountOperations, Shared>[] = [
	...pendingOperations,
	'sync',
	'signing',
	'signatures',
	'renameDevice',
	'revoke',
	'setupRecovery',
	'getDehydratedDevice',
	'putDehydratedDevice',
	'dehydratedEvents',
	'backupKeys',
	'restoreKeys',
	'backupStatus',
	'beginRotation',
	'stageKeys',
	'readStage',
	'commitRotation',
	'cancelRotation',
	'restoreSession',
	'trustQuery',
	'trustSign',
];

export function matrixDeviceOwner(
	username: string | undefined,
	serverName: string | undefined,
	expected: string | undefined,
	deviceId: string,
) {
	if (!expected || deviceId !== expected || !serverName || !username || username.startsWith('@') || username.includes(':')) {
		return;
	}
	return `@${username}:${serverName}`;
}

export function canManageMatrixKeys(status: string, op: string, stepUp?: { enabled: boolean; checked: boolean }): boolean {
	if (op === 'resetIdentity') {
		return (status === 'active' || status === 'pending') && stepUp?.enabled === true && stepUp.checked === true;
	}
	if (status === 'active') return true;
	if (status === 'unknown') return op === 'upload';
	return status === 'pending' && pendingOperations.some((name) => name === op);
}

export function permittedMatrixOperation(op: string, rid: string | undefined) {
	return (
		sharedOperations.some((name) => name === op) || (rid === undefined ? accountOperations : roomOperations).some((name) => name === op)
	);
}

// This validates the envelope. Each operation still validates its own untrusted payload.
export const isMatrixDeviceRequest = ajv.compile<MatrixDeviceRequest>({
	type: 'object',
	properties: {
		rid: { type: 'string', minLength: 1 },
		deviceId: { type: 'string', minLength: 1 },
		op: { type: 'string', enum: [...sharedOperations, ...roomOperations, ...accountOperations] },
		body: { type: 'object' },
	},
	required: ['deviceId', 'op', 'body'],
	additionalProperties: false,
});

export const isMatrixResetRequest = ajv.compile<{ deviceId: string; body: MatrixOperations['resetIdentity']['body'] }>({
	type: 'object',
	properties: {
		deviceId: { type: 'string', minLength: 1 },
		body: {
			type: 'object',
			properties: {
				previousMaster: { type: 'string', minLength: 1 },
				signing: {
					type: 'object',
					properties: {
						master_key: { type: 'object' },
						self_signing_key: { type: 'object' },
						user_signing_key: { type: 'object' },
					},
					required: ['master_key', 'self_signing_key', 'user_signing_key'],
					additionalProperties: false,
				},
				signatures: { type: 'object', minProperties: 1 },
			},
			required: ['previousMaster', 'signing', 'signatures'],
			additionalProperties: false,
		},
	},
	required: ['deviceId', 'body'],
	additionalProperties: false,
});

/** Event IDs distinguish missed transitions even when the effective membership or policy has reverted. */
export function matrixAudience(roomId: string, state: State, deviceRevision: string) {
	const entries: [string, string, object][] = [];
	for (const [key, event] of state) {
		if (key.startsWith(memberPrefix) || key === encryptionKey || key === historyKey) {
			entries.push([key, event.eventId, event.getContent()]);
		}
	}
	entries.sort(([a], [b]) => {
		if (a === b) return 0;
		return a < b ? -1 : 1;
	});
	const epoch = JSON.stringify(
		[roomId, deviceRevision, entries],
		['membership', 'history_visibility', 'algorithm', 'rotation_period_ms', 'rotation_period_msgs'],
	);
	return createHash('sha256').update(epoch).digest('hex');
}

export function isCurrentMatrixShare(roomId: string, state: State, body: Record<string, unknown>) {
	return typeof body.revision === 'string' && body.audience === matrixAudience(roomId, state, body.revision);
}

function hasEventId({ eventId }: { readonly eventId: string }) {
	return typeof eventId === 'string' && eventId.startsWith('$') && eventId.length > 1;
}

function joinedMembers(state: State, channel: boolean, encrypted: boolean) {
	const peers: string[] = [];
	for (const [key, event] of state) {
		if (!key.startsWith(memberPrefix)) {
			continue;
		}
		const content = event.getContent();
		if (!content || !('membership' in content)) {
			return;
		}
		if ((encrypted || (channel && content.membership === 'join')) && !hasEventId(event)) {
			return;
		}
		switch (content.membership) {
			case 'invite':
			case 'leave':
			case 'ban':
			case 'knock':
				continue;
			case 'join':
				break;
			default:
				return;
		}
		const mxid = key.slice(memberPrefix.length);
		if (!USERNAME_REGEX.test(mxid) || (!channel && encrypted && peers.length === 2)) {
			return;
		}
		peers.push(mxid);
	}
	return peers;
}

function hasPrivateState(room: IRoomNativeFederated, state: State) {
	if (!room.federated || room.encrypted || !ROOM_ID_REGEX.test(room.federation?.mrid) || !state.has('m.room.create:')) {
		return false;
	}
	const rules = state.get('m.room.join_rules:')?.getContent();
	const rule = rules && 'join_rule' in rules && rules.join_rule;
	if (room.t === 'p') {
		return rule === 'invite';
	}
	if (room.t !== 'd' || (room.usersCount > 2 && state.has(encryptionKey))) {
		return false;
	}
	return !rules || rule === 'invite' || rule === 'private';
}

function hasParticipants(op: string, room: IRoomNativeFederated, peers: string[]) {
	if (op === 'verificationEvents' || op === 'verificationSend')
		return room.t === 'd' && peers.length === 2 && Boolean(room.federation.encryption);
	return room.t !== 'd' || (op !== 'send' && op !== 'uploadMedia') || peers.length === 2;
}

export function resolveMatrixDeviceRoom(userId: string, room: IRoomNativeFederated, state: State, op: string) {
	if (!hasPrivateState(room, state)) {
		return;
	}
	const encryptionEvent = state.get(encryptionKey);
	const encryption = encryptionEvent?.getContent();
	const projected = room.federation.encryption;
	if (encryptionEvent) {
		const history = state.get(historyKey);
		if (!hasEventId(encryptionEvent) || (history && !hasEventId(history))) {
			return;
		}
		// Visibility changes rotate the audience but never grant room keys to non-joined users.
		if (history) {
			const policy = history.getContent();
			const visibility = policy && 'history_visibility' in policy && policy.history_visibility;
			if (typeof visibility !== 'string' || !historyPolicies.includes(visibility)) return;
		}
		if (!encryption || !('algorithm' in encryption) || encryption.algorithm !== megolm || (projected && projected.algorithm !== megolm)) {
			return;
		}
	} else if (op !== 'info' || projected) {
		return;
	}
	const channel = room.t === 'p';
	const peers = joinedMembers(state, channel, Boolean(encryptionEvent));
	if (!peers?.includes(userId) || !hasParticipants(op, room, peers)) {
		return;
	}

	let membership: string | undefined;
	if (channel && (op === 'info' || op === 'readInfo' || op === 'send')) {
		// A member who leaves and rejoins must not reuse the previous outbound Megolm session.
		const joined = peers.sort().map((mxid) => [mxid, state.get(`${memberPrefix}${mxid}`)?.eventId]);
		membership = createHash('sha256').update(JSON.stringify(joined)).digest('hex');
	}

	return { userId, roomId: room.federation.mrid, peers, encryption: encryption ?? null, ...(membership && { membership }) };
}
