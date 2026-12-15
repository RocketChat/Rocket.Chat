import type { IRoom } from '@rocket.chat/core-typings';

import type { IRoomTypeClientDirectives } from '../../../../definition/IRoomTypeConfig';
import { RoomSettingsEnum } from '../../../../definition/IRoomTypeConfig';

const add = jest.fn();
const peek = jest.fn();

jest.mock('../roomCoordinator', () => ({
	roomCoordinator: {
		add: (...args: unknown[]) => add(...args),
	},
}));
jest.mock('../../settings', () => ({ settings: { peek: (id: string) => peek(id) } }));
jest.mock('../../../stores', () => ({ Rooms: {} }));
jest.mock('../../federation/Federation', () => ({}));
jest.mock('../../getRoomAvatarURL', () => ({ getRoomAvatarURL: jest.fn() }));
jest.mock('../../../../lib/rooms/roomTypes/private', () => ({ getPrivateRoomType: () => ({ identifier: 'p' }) }));

describe('private group settings (fmn-spiral-6 managed-rooms R14)', () => {
	let directives: Pick<IRoomTypeClientDirectives, 'allowRoomSettingChange'>;

	beforeAll(async () => {
		await import('./private');
		directives = add.mock.calls[0][1];
	});

	const hosted = {
		_id: 'r1',
		t: 'p',
		xmppFederation: { version: 1, role: 'host-muc', origin: 'rc.tld', muc: 'team@conference.rc.tld' },
	} as unknown as IRoom;

	it('offers a join code on a group hosted over XMPP while the FMN profile is on', () => {
		peek.mockImplementation((id: string) => id === 'XMPP_Server_FMN_Profile');
		expect(directives.allowRoomSettingChange(hosted, RoomSettingsEnum.JOIN_CODE)).toBe(true);
	});

	it('offers none off the profile, nor on any other group', () => {
		peek.mockReturnValue(false);
		expect(directives.allowRoomSettingChange(hosted, RoomSettingsEnum.JOIN_CODE)).toBe(false);

		peek.mockImplementation((id: string) => id === 'XMPP_Server_FMN_Profile');
		expect(directives.allowRoomSettingChange({ _id: 'r2', t: 'p' } as IRoom, RoomSettingsEnum.JOIN_CODE)).toBe(false);
	});
});
