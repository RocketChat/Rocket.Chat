import type { IAppsRoom } from '@rocket.chat/apps';
import { RoomType } from '@rocket.chat/apps-engine/definition/rooms';
import { UserStatus, type IRoom } from '@rocket.chat/core-typings';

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
			u: { _id: 'rocket.cat', username: 'rocket.cat' },
			msgs: 41,
			usersCount: 1,
			lm: new Date('2019-04-07T23:45:25.407Z'),
			fname: 'Livechat Guest',
			t: 'l',
			ts: new Date('2019-04-06T03:56:17.040Z'),
			v: {
				_id: 'yDLaWs5Rzf5mzQsmB',
				username: 'guest-4',
				token: 'tkps932ccsl6me7intd3',
				status: UserStatus.AWAY,
				activity: [],
			},
			servedBy: {
				_id: 'rocket.cat',
				username: 'rocket.cat',
				ts: new Date('2019-04-06T03:56:17.040Z'),
			},
			cl: false,
			open: true,
			_updatedAt: new Date('2019-04-07T23:45:25.469Z'),
			lastMessage: {
				_id: 'zgEMhaMLCyDPu7xMn',
				rid: 'JceP6CZrpcA4j3NNe',
				msg: 'a',
				ts: new Date('2019-04-07T23:45:25.407Z'),
				u: {
					_id: '3Wz2wANqwrd7Hu5Fo',
					username: 'dgubert',
					name: 'Douglas Gubert',
				},
				_updatedAt: new Date('2019-04-07T23:45:25.433Z'),
				mentions: [],
				channels: [],
			},
			metrics: {
				v: {
					lq: new Date('2019-04-06T03:57:28.263Z'),
				},
				reaction: {
					ft: 60.043,
					tt: 52144.278,
				},
				response: {
					avg: 26072.0655,

					ft: 59.896,
					total: 2,
					tt: 52144.131,
				},
				servedBy: {
					lr: new Date('2019-04-06T18:25:32.394Z'),
				},
			},
			responseBy: {
				lastMessageTs: new Date('2019-04-07T23:45:25.407Z'),
				firstResponseTs: new Date('2019-04-07T23:45:25.407Z'),
				_id: 'rocket.cat',
				username: 'rocket.cat',
			},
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
			createdAt: new Date('2019-04-06T03:56:17.040Z'),
			type: RoomType.LIVE_CHAT,
			messageCount: 41,
			displaySystemMessages: true,
			isReadOnly: false,
			isDefault: false,
			updatedAt: new Date('2019-04-07T23:45:25.469Z'),
			lastModifiedAt: new Date('2019-04-07T23:45:25.407Z'),
			customFields: {},
		} satisfies IAppsRoom,
	} satisfies Record<string, Partial<IAppsRoom>>;
}
