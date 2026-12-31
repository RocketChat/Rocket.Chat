import { LocalBroker, ServiceClass, api } from '@rocket.chat/core-services';
import type { IRoomService } from '@rocket.chat/core-services';
import type { IRoom, IUser } from '@rocket.chat/core-typings';
import { federationSDK } from '@rocket.chat/federation-sdk';
import { mockModel } from '@rocket.chat/models/testing';

import { getOrCreateFederatedUser } from '../helpers/getOrCreateFederatedUser';
import { member } from './member';

jest.mock('@rocket.chat/federation-sdk', () => ({
	federationSDK: { getConfig: () => 'local.test', eventEmitterService: { on: jest.fn() } },
}));
jest.mock('../helpers/getOrCreateFederatedUser', () => ({ getOrCreateFederatedUser: jest.fn() }));
jest.mock('../services/MatrixMediaService', () => ({ MatrixMediaService: {} }));

class RoomService extends ServiceClass implements Pick<IRoomService, 'performUserRemoval' | 'performUserUnban' | 'performUserBan'> {
	protected name = 'room';

	calls: [string, IUser['_id'], IUser['_id']?][] = [];

	async performUserRemoval(_room: IRoom, user: IUser): Promise<void> {
		this.calls.push(['removal', user._id]);
	}

	async performUserUnban(_room: IRoom, user: IUser, byUser: IUser): Promise<void> {
		this.calls.push(['unban', user._id, byUser._id]);
	}

	async performUserBan(_room: IRoom, user: IUser, byUser: IUser): Promise<void> {
		this.calls.push(['ban', user._id, byUser._id]);
	}
}

const service = new RoomService();
const alice = { _id: 'alice', username: 'alice' };
const moderator = { _id: 'moderator', username: '@mod:remote.test' };
let status: 'BANNED' | undefined;
let receive: (payload: unknown) => Promise<void>;

const send = (membership: string, unsigned?: object) =>
	receive({
		event: { room_id: '!room:remote.test', state_key: '@alice:local.test', sender: '@mod:remote.test', content: { membership }, unsigned },
	});

beforeAll(() => {
	api.setBroker(new LocalBroker());
	api.registerService(service);
	mockModel('Users', { findOneByUsername: async (username: string) => (username === 'alice' ? alice : null) });
	mockModel('Rooms', { findOneFederatedByMrid: async () => ({ _id: 'room', t: 'p' }) });
	mockModel('Subscriptions', { findOneByRoomIdAndUserId: async () => ({ _id: 'sub', status }) });
	member();
	receive = jest
		.mocked(federationSDK.eventEmitterService.on)
		.mock.calls.find(([name]) => name === 'homeserver.matrix.membership')?.[1] as typeof receive;
});

afterAll(() => api.destroyService(service));

beforeEach(() => {
	service.calls = [];
	status = undefined;
	jest.mocked(getOrCreateFederatedUser).mockResolvedValue(moderator as Awaited<ReturnType<typeof getOrCreateFederatedUser>>);
});

describe('a moderator this workspace has never seen', () => {
	it('removes a user', async () => {
		await send('leave', { prev_content: { membership: 'join' } });
		expect(service.calls).toEqual([['removal', 'alice']]);
	});

	it('removes a user when the event has no unsigned data', async () => {
		await send('leave');
		expect(service.calls).toEqual([['removal', 'alice']]);
	});

	it('bans a user', async () => {
		await send('ban');
		expect(service.calls).toEqual([['ban', 'alice', 'moderator']]);
	});

	it('unbans a user', async () => {
		status = 'BANNED';
		await send('leave', { prev_content: { membership: 'ban' } });
		expect(service.calls).toEqual([['unban', 'alice', 'moderator']]);
	});
});
