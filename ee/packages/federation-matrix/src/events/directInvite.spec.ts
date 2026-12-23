import { Room } from '@rocket.chat/core-services';
import { federationSDK } from '@rocket.chat/federation-sdk';
import { mockModel } from '@rocket.chat/models/testing';

import { member } from './member';

jest.mock('@rocket.chat/core-services', () => ({ Room: { create: jest.fn().mockResolvedValue({ _id: 'local-room', t: 'd' }) } }));
jest.mock('@rocket.chat/federation-sdk', () => ({
	federationSDK: { getConfig: () => 'rc2', eventEmitterService: { on: jest.fn() } },
}));

describe('Incoming Matrix direct invitations', () => {
	const inviter = { _id: 'remote', username: '@alice:rc1' };
	const invitee = { _id: 'local', username: 'meshpeer' };
	const roomId = '!direct:rc1';

	beforeAll(() => {
		mockModel('Users', { findOneByUsername: async (name: string) => (name === invitee.username ? invitee : inviter) });
		mockModel('Rooms', { findOneFederatedByMrid: async () => null });
		mockModel('Subscriptions', { findOneByRoomIdAndUserId: async () => ({ status: 'INVITED' }) });
		member();
	});

	it.each([undefined, { algorithm: 'm.megolm.v1.aes-sha2', rotation_period_msgs: 17 }])(
		'projects the original invite policy %j on the recipient without native encryption',
		async (encryption) => {
			const membership = jest
				.mocked(federationSDK.eventEmitterService.on)
				.mock.calls.find(([name]) => name === 'homeserver.matrix.membership');
			if (!membership) throw new Error('Membership handler not registered');
			const receive = membership[1] as (data: { event: object }) => Promise<void>;
			const create = jest.mocked(Room.create);
			create.mockClear();
			await receive({
				event: {
					type: 'm.room.member',
					room_id: roomId,
					sender: inviter.username,
					state_key: '@meshpeer:rc2',
					content: { membership: 'invite', is_direct: true },
					unsigned: {
						invite_room_state: [
							{ type: 'm.room.create', sender: inviter.username, state_key: '', content: { room_version: '11' } },
							{ type: 'm.room.join_rules', state_key: '', content: { join_rule: 'invite' } },
							...(encryption ? [{ type: 'm.room.encryption', state_key: '', content: encryption }] : []),
						],
					},
				},
			});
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
