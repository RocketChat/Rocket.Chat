import { faker } from '@faker-js/faker';
import type { IAppsMessage } from '@rocket.chat/apps';
import { RoomType } from '@rocket.chat/apps-engine/definition/rooms';
import type { IMessage } from '@rocket.chat/core-typings';

import { UsersMock } from './models/Users.mock';
import { createFakeMessage, createFakeMessageWithAttachment } from '../../../data';

const sender = UsersMock.convertedData['rocket.cat'];

export const appMessageMock = {
	id: 'appMessageMock',
	text: 'rocket.cat',
	createdAt: new Date('2019-03-30T01:22:08.389Z'),
	updatedAt: new Date('2019-03-30T01:22:08.412Z'),
	groupable: false,
	room: {
		id: 'GENERAL',
		displayName: 'general',
		slugifiedName: 'general',
		type: RoomType.CHANNEL,
		usernames: ['rocket.cat'],
		creator: sender,
	},
	sender,
	_unmappedProperties_: {
		t: 'uj',
	},
} satisfies IAppsMessage & { _unmappedProperties_: Pick<IMessage, 't'> };

export const appPartialMessageMock = {
	id: 'appPartialMessageMock',
	text: 'rocket.cat',
	groupable: false,
	emoji: ':smirk:',
	alias: 'rocket.feline',
} satisfies Partial<IAppsMessage>;

export const appMessageInvalidRoomMock = {
	...appMessageMock,
	id: 'appMessageInvalidRoomMock',
	room: { ...appMessageMock.room, id: 'INVALID IDENTIFICATION', displayName: 'Mocked Room', slugifiedName: 'mocked-room' },
};

const testUsername = faker.internet.username();
const testUserId = faker.database.mongodbObjectId();
export const exportMessagesMock = [
	createFakeMessage({ t: 'uj', u: { _id: testUserId, username: testUsername }, msg: testUsername }),
	createFakeMessageWithAttachment(),
	createFakeMessageWithAttachment({
		attachments: [
			{
				type: 'file',
				title_link: '/file-upload/txt-file-id/test.txt',
			},
		],
	}),
	createFakeMessage(),
	createFakeMessage({ t: 'ujt', u: { _id: testUserId, username: testUsername }, msg: testUsername }),
];
