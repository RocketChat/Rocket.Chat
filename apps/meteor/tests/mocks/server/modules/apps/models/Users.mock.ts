import type { IAppsUser } from '@rocket.chat/apps';
import { UserStatusConnection, UserType } from '@rocket.chat/apps-engine/definition/users';
import { UserStatus, type IUser } from '@rocket.chat/core-typings';

import { BaseModelMock } from './BaseModel.mock';

export class UsersMock extends BaseModelMock {
	data = {
		'rocket.cat': {
			_id: 'rocket.cat',
			createdAt: new Date('2019-03-27T20:51:36.821Z'),
			avatarOrigin: 'local',
			name: 'Rocket.Cat',
			username: 'rocket.cat',
			status: UserStatus.ONLINE,
			statusDefault: UserStatus.ONLINE,
			utcOffset: 0,
			active: true,
			type: 'bot',
			_updatedAt: new Date('2019-03-30T01:11:50.496Z'),
			roles: ['bot'],
		},
	} satisfies Record<string, IUser>;

	static convertedData = {
		'rocket.cat': {
			id: 'rocket.cat',
			username: 'rocket.cat',
			emails: [
				{
					address: 'rocketcat@rocket.chat',
					verified: true,
				},
			],
			type: UserType.BOT,
			isEnabled: true,
			name: 'Rocket.Cat',
			roles: ['bot'],
			status: 'online',
			statusConnection: UserStatusConnection.ONLINE,
			utcOffset: 0,
			createdAt: new Date(),
			updatedAt: new Date(),
			lastLoginAt: new Date('2019-03-30T01:11:50.496Z'),
		},
	} satisfies Record<string, IAppsUser>;
}
