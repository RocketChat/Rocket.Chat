import { LocalBroker, ServiceClass, api } from '@rocket.chat/core-services';
import type { IRoomService, ISettingsService } from '@rocket.chat/core-services';
import type { IRoom, IUser, SettingValue } from '@rocket.chat/core-typings';
import { FederationRequestError, federationSDK } from '@rocket.chat/federation-sdk';
import { mockModel } from '@rocket.chat/models/testing';

import { FederationMatrix } from './FederationMatrix';

jest.mock('@rocket.chat/federation-sdk', () => ({
	federationSDK: { acceptInvite: jest.fn(), rejectInvite: jest.fn(), getLatestRoomState: jest.fn().mockResolvedValue(new Map()) },
	roomIdSchema: { parse: (id: string) => id },
	FederationRequestError: class FederationRequestError extends Error {
		constructor(
			readonly response: { status: number },
			errorText: string,
		) {
			super(errorText);
		}
	},
}));

class SettingsService extends ServiceClass implements Pick<ISettingsService, 'get'> {
	protected name = 'settings';

	async get<T extends SettingValue>(settingId: string): Promise<T> {
		return (settingId === 'Federation_Service_Domain' ? 'local.test' : undefined) as T;
	}
}

class RoomService extends ServiceClass implements Pick<IRoomService, 'performUserRemoval'> {
	protected name = 'room';

	removed: { rid: IRoom['_id']; uid: IUser['_id'] }[] = [];

	async performUserRemoval(room: IRoom, user: IUser): Promise<void> {
		this.removed.push({ rid: room._id, uid: user._id });
	}
}

const room = { _id: 'room1', t: 'p', federated: true, federation: { version: 1, mrid: '!room1:remote.test', origin: 'remote.test' } };
const user = { _id: 'user1', username: 'alice' };

const settings = new SettingsService();
const roomService = new RoomService();
const federation = new FederationMatrix();

const acceptInvite = jest.mocked(federationSDK.acceptInvite);
const rejectInvite = jest.mocked(federationSDK.rejectInvite);

const remoteRefusal = () =>
	new FederationRequestError(
		{
			ok: false,
			status: 403,
			headers: {},
			buffer: jest.fn(),
			json: jest.fn(),
			text: jest.fn(),
			multipart: jest.fn(),
			body: jest.fn(),
		},
		'Forbidden',
	);

describe('FederationMatrix.handleInvite', () => {
	let invited: boolean;

	beforeAll(async () => {
		api.setBroker(new LocalBroker());
		api.registerService(settings);
		api.registerService(roomService);
		await federation.started();

		mockModel('Subscriptions', { findInvitedSubscription: async () => (invited ? { _id: 'sub1', status: 'INVITED' } : null) });
		mockModel('Rooms', { findOneById: async () => room });
		mockModel('Users', { findOneById: async () => user });
	});

	afterAll(async () => {
		await api.destroyService(settings);
		await api.destroyService(roomService);
	});

	beforeEach(() => {
		invited = true;
		roomService.removed = [];
		acceptInvite.mockReset().mockResolvedValue(undefined);
		rejectInvite.mockReset().mockResolvedValue(undefined);
	});

	it('joins the federated room as the invited user when they accept', async () => {
		await federation.handleInvite('room1', 'user1', 'accept');

		expect(acceptInvite).toHaveBeenCalledWith('!room1:remote.test', '@alice:local.test');
		expect(rejectInvite).not.toHaveBeenCalled();
	});

	it('declines the federated invite when the user rejects it', async () => {
		await federation.handleInvite('room1', 'user1', 'reject');

		expect(rejectInvite).toHaveBeenCalledWith('!room1:remote.test', '@alice:local.test');
		expect(roomService.removed).toEqual([]);
	});

	it('removes the user from the room when the remote server refuses the rejection', async () => {
		rejectInvite.mockRejectedValue(remoteRefusal());

		await federation.handleInvite('room1', 'user1', 'reject');

		expect(roomService.removed).toEqual([{ rid: 'room1', uid: 'user1' }]);
	});

	it('refuses to answer an invite the user never got', async () => {
		invited = false;

		await expect(federation.handleInvite('room1', 'user1', 'accept')).rejects.toThrow('No subscription found');
		expect(acceptInvite).not.toHaveBeenCalled();
	});
});
