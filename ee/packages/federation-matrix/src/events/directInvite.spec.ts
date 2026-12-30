import { Room } from '@rocket.chat/core-services';
import { federationSDK } from '@rocket.chat/federation-sdk';
import { mockModel } from '@rocket.chat/models/testing';

import { member } from './member';

jest.mock('@rocket.chat/core-services', () => ({ Room: { create: jest.fn().mockResolvedValue({ _id: 'local-room', t: 'd' }) } }));
jest.mock('@rocket.chat/federation-sdk', () => ({
	federationSDK: { getConfig: () => 'rc2', eventEmitterService: { on: jest.fn() } },
}));

describe('Incoming Matrix direct invitations', () => {
	const receive = async (content: object, state: object[]) => {
		const membership = jest
			.mocked(federationSDK.eventEmitterService.on)
			.mock.calls.find(([name]) => name === 'homeserver.matrix.membership');
		if (!membership) throw new Error('Membership handler not registered');
		await (membership[1] as (data: { event: object }) => Promise<void>)({
			event: {
				type: 'm.room.member',
				room_id: roomId,
				sender: inviter.username,
				state_key: '@meshpeer:rc2',
				content: { membership: 'invite', ...content },
				unsigned: { invite_room_state: state },
			},
		});
	};
	const inviter = { _id: 'remote', username: '@alice:rc1' };
	const invitee = { _id: 'local', username: 'meshpeer' };
	const roomId = '!direct:rc1';

	beforeAll(() => {
		mockModel('Users', { findOneByUsername: async (name: string) => (name === invitee.username ? invitee : inviter) });
		mockModel('Rooms', { findOneFederatedByMrid: async () => null });
		mockModel('Subscriptions', { findOneByRoomIdAndUserId: async () => ({ status: 'INVITED' }) });
		member();
	});

	const encryptionState = { type: 'm.room.encryption', state_key: '', content: { algorithm: 'm.megolm.v1.aes-sha2' } };
	it.each([
		['an unnamed room as a DM', [], { type: 'd', name: inviter.username }],
		['an unnamed encrypted room as a channel titled with the inviter', [encryptionState], { type: 'p', fname: inviter.username }],
		['a named room as a channel', [{ type: 'm.room.name', state_key: '', content: { name: 'Team' } }], { type: 'p', fname: 'Team:rc1' }],
	])('shows an invite that does not say it is direct to %s', async (_, state, { type, fname }: { type: string; fname?: string }) => {
		const create = jest.mocked(Room.create);
		create.mockClear();
		await receive({}, state);
		expect(create).toHaveBeenCalledWith(
			inviter._id,
			expect.objectContaining({ type, extraData: expect.objectContaining(fname ? { fname } : { federated: true }) }),
		);
	});

	it.each([undefined, { algorithm: 'm.megolm.v1.aes-sha2', rotation_period_msgs: 17 }])(
		'projects the original invite policy %j on the recipient without native encryption',
		async (encryption) => {
			const create = jest.mocked(Room.create);
			create.mockClear();
			await receive({ is_direct: true }, [
				{ type: 'm.room.create', sender: inviter.username, state_key: '', content: { room_version: '11' } },
				{ type: 'm.room.join_rules', state_key: '', content: { join_rule: 'invite' } },
				...(encryption ? [{ type: 'm.room.encryption', state_key: '', content: encryption }] : []),
			]);
			expect(create).toHaveBeenCalledWith(inviter._id, {
				type: 'd',
				name: inviter.username,
				members: [invitee.username, inviter.username],
				options: { creator: inviter._id, forceNew: true },
				extraData: {
					federated: true,
					federation: { version: 1, origin: 'rc1', mrid: roomId, ...(encryption && { encryption }) },
				},
			});
		},
	);
});
