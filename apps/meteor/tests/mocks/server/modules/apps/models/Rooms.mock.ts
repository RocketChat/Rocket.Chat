import type { IAppsRoom } from '@rocket.chat/apps';
import { RoomType } from '@rocket.chat/apps-engine/definition/rooms';
import type { IRoom } from '@rocket.chat/core-typings';

import { BaseModelMock } from './BaseModel.mock';
import { UsersMock } from './Users.mock';
import { createFakeOmnichannelRoom } from '../../../../data';

export class RoomsMock extends BaseModelMock {
	data = {
		GENERAL: {
			_id: 'GENERAL',
			u: { _id: 'rocket.cat', username: 'rocket.cat' },
			ts: new Date('2019-03-27T20:51:36.808Z'),
			t: 'c',
			name: 'general',
			usernames: [],
			msgs: 31,
			usersCount: 3,
			default: true,
			_updatedAt: new Date('2019-04-10T17:44:34.931Z'),
			lastMessage: {
				_id: '1',
				t: 'uj',
				rid: 'GENERAL',
				ts: new Date('2019-03-30T01:22:08.389Z'),
				msg: 'rocket.cat',
				u: {
					_id: 'rocket.cat',
					username: 'rocket.cat',
				},
				groupable: false,
				_updatedAt: new Date('2019-03-30T01:22:08.412Z'),
			},
			lm: new Date('2019-04-10T17:44:34.873Z'),
		},

		LivechatRoom: createFakeOmnichannelRoom({
			_id: 'LivechatRoom',
			name: 'livechat-guest',
			fname: 'Livechat Guest',
			u: { _id: 'rocket.cat', username: 'rocket.cat' },
		}),
	} satisfies Record<string, IRoom>;

	static convertedData = {
		GENERAL: {
			id: 'GENERAL',
			slugifiedName: 'general',
			displayName: undefined,
			creator: UsersMock.convertedData['rocket.cat'],
			usernames: ['rocket.cat'],
			createdAt: new Date('2019-03-27T20:51:36.808Z'),
			type: RoomType.CHANNEL,
			messageCount: 31,
			displaySystemMessages: true,
			isReadOnly: false,
			isDefault: true,
			updatedAt: new Date('2019-04-10T17:44:34.931Z'),
			lastModifiedAt: new Date('2019-04-10T17:44:34.873Z'),
			customFields: {},
		} satisfies IAppsRoom,

		GENERALPartial: {
			id: 'GENERAL',
			slugifiedName: 'general',
			displaySystemMessages: true,
			updatedAt: new Date('2019-04-10T17:44:34.931Z'),
		},

		GENERALPartialWithOptionalProps: {
			id: 'GENERAL',
			slugifiedName: 'general',
			displaySystemMessages: true,
			updatedAt: new Date('2019-04-10T17:44:34.931Z'),
			messageCount: 40,
			type: RoomType.CHANNEL,
		},

		UpdatedRoom: {
			customFields: { custom: 'field' },
		},

		LivechatRoom: {
			id: 'LivechatRoom',
			slugifiedName: 'livechat-guest',
			displayName: 'Livechat Guest',
			creator: UsersMock.convertedData['rocket.cat'],
			usernames: ['rocket.cat'],
			type: RoomType.LIVE_CHAT,
		} satisfies IAppsRoom,
	} satisfies Record<string, Partial<IAppsRoom>>;
}
