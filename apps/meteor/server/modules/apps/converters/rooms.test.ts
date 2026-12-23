import { before, describe, it } from 'node:test';

import type { IAppRoomsConverter, IAppsRoom } from '@rocket.chat/apps';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';

import { createFakeMessage } from '../../../../tests/mocks/data';
import { RoomsMock } from '../../../../tests/mocks/server/modules/apps/models/Rooms.mock';
import { UsersMock } from '../../../../tests/mocks/server/modules/apps/models/Users.mock';
import { converterOrchestrator } from '../../../../tests/mocks/server/modules/apps/orchestrator.mock';
import { AppRoomsConverter } from './rooms';

describe('The AppRoomsConverter instance', () => {
	let roomConverter: IAppRoomsConverter;
	let roomsMock: RoomsMock;

	// Exercise sparse updates without adding the fields whose absence the tests assert.
	const convertPartialRoom = (room: Partial<IAppsRoom>) => roomConverter.convertAppRoom(room as IAppsRoom, true);

	before(() => {
		mockModel('Users', new UsersMock());

		roomConverter = new AppRoomsConverter(converterOrchestrator);
		roomsMock = new RoomsMock();
	});

	describe('when converting a room from Rocket.Chat to the Engine schema', () => {
		it('should return `undefined` when `originalRoom` is falsy', async () => {
			const appRoom = await roomConverter.convertRoom(undefined);

			expect(appRoom).to.be.undefined;
		});

		it('should return a proper schema', async () => {
			const mockedRoom = roomsMock.findOneById('GENERAL');
			const appRoom = await roomConverter.convertRoom(mockedRoom);

			expect(appRoom).to.have.property('id', mockedRoom._id);
			expect(appRoom).to.have.property('type', mockedRoom.t);
			expect(appRoom).to.have.property('slugifiedName', mockedRoom.name);
			expect(appRoom).to.have.property('createdAt').which.equalTime(mockedRoom.ts);
			expect(appRoom).to.have.property('updatedAt').which.equalTime(mockedRoom._updatedAt);
			expect(appRoom).to.have.property('messageCount', mockedRoom.msgs);
		});

		it('should convert the Livechat room name and creator to the Apps schema', async () => {
			const room = await roomConverter.convertRoom(roomsMock.findOneById('LivechatRoom'));
			const expected = RoomsMock.convertedData.LivechatRoom;

			expect(room.slugifiedName).to.equal(expected.slugifiedName);
			expect(room.creator?.id).to.equal(expected.creator.id);
		});

		it('does not include a Matrix envelope in raw or resolved room lookups', async () => {
			const lastMessage = createFakeMessage({
				t: 'e2e',
				msg: '',
				content: { algorithm: 'm.megolm.v1.aes-sha2', ciphertext: 'private ciphertext', session_id: 'session' },
			});
			const room = { ...roomsMock.findOneById('GENERAL'), lastMessage };
			for (const converted of [await roomConverter.convertRoom(room), await roomConverter.convertRoomRaw(room)]) {
				expect(JSON.stringify(converted)).not.to.include('private ciphertext');
			}
			expect(room.lastMessage.content?.ciphertext).to.equal('private ciphertext');
		});

		it('should not mutate the original room object', async () => {
			const rocketchatRoomMock = structuredClone(roomsMock.findOneById('GENERAL'));

			await roomConverter.convertRoom(rocketchatRoomMock);

			expect(rocketchatRoomMock).to.deep.equal(roomsMock.findOneById('GENERAL'));
		});

		it('should add an `_unmappedProperties_` field to the converted room which contains the `lastMessage` property of the room', async () => {
			const mockedRoom = roomsMock.findOneById('GENERAL');
			const appMessage = await roomConverter.convertRoom(mockedRoom);

			expect(appMessage).to.have.property('_unmappedProperties_').which.has.property('lastMessage').to.deep.equal(mockedRoom.lastMessage);
		});
	});

	describe('when converting a room from the Engine schema back to Rocket.Chat', () => {
		it('should return `undefined` when `room` is falsy', async () => {
			const rocketchatMessage = await roomConverter.convertAppRoom(undefined);

			expect(rocketchatMessage).to.be.undefined;
		});

		it('should return a proper schema', async () => {
			const appRoom = RoomsMock.convertedData.GENERAL;
			const rocketchatRoom = await roomConverter.convertAppRoom(appRoom);

			expect(rocketchatRoom).to.have.property('_id', appRoom.id);
			expect(rocketchatRoom).to.have.property('ts', appRoom.createdAt);
			expect(rocketchatRoom).to.have.property('lm', appRoom.lastModifiedAt);
			expect(rocketchatRoom).to.have.property('_updatedAt', appRoom.updatedAt);
			expect(rocketchatRoom).to.have.property('t', appRoom.type);
			expect(rocketchatRoom).to.have.property('name', appRoom.slugifiedName);
		});

		it('should return a proper schema when receiving a partial object', async () => {
			const appRoom = RoomsMock.convertedData.GENERALPartial;
			const rocketchatRoom = await convertPartialRoom(appRoom);

			expect(rocketchatRoom).to.have.property('_id', appRoom.id);
			expect(rocketchatRoom).to.have.property('name', appRoom.slugifiedName);
			expect(rocketchatRoom).to.have.property('sysMes', appRoom.displaySystemMessages);
			expect(rocketchatRoom).to.have.property('_updatedAt', appRoom.updatedAt);

			expect(rocketchatRoom).to.not.have.property('msgs');
			expect(rocketchatRoom).to.not.have.property('ro');
			expect(rocketchatRoom).to.not.have.property('default');
			expect(rocketchatRoom).to.not.have.property('t');
		});

		it('should return a proper schema when receiving a partial object', async () => {
			const appRoom = RoomsMock.convertedData.GENERALPartialWithOptionalProps;
			const rocketchatRoom = await convertPartialRoom(appRoom);

			expect(rocketchatRoom).to.have.property('_id', appRoom.id);
			expect(rocketchatRoom).to.have.property('name', appRoom.slugifiedName);
			expect(rocketchatRoom).to.have.property('sysMes', appRoom.displaySystemMessages);
			expect(rocketchatRoom).to.have.property('_updatedAt', appRoom.updatedAt);
			expect(rocketchatRoom).to.have.property('msgs', appRoom.messageCount);
			expect(rocketchatRoom).to.have.property('t', 'c');

			expect(rocketchatRoom).to.not.have.property('ro');
			expect(rocketchatRoom).to.not.have.property('default');
		});

		it('should not include properties that are not present in the app room', async () => {
			const appRoom = RoomsMock.convertedData.UpdatedRoom;
			const rocketchatRoom = await convertPartialRoom(appRoom);

			expect(rocketchatRoom).to.have.property('customFields');
			expect(rocketchatRoom).to.not.have.property('_id');
			expect(rocketchatRoom).to.not.have.property('t');
		});

		it('should not include name as undefined if the room doesnt have a name property', async () => {
			const appRoom = RoomsMock.convertedData.UpdatedRoom;
			const rocketchatRoom = await convertPartialRoom(appRoom);

			expect(rocketchatRoom.name).to.be.undefined;
		});

		it('should include a name if the source room has slugifiedName property', async () => {
			const appRoom = RoomsMock.convertedData.GENERALPartialWithOptionalProps;
			const rocketchatRoom = await convertPartialRoom(appRoom);

			expect(rocketchatRoom.name).to.equal(appRoom.slugifiedName);
		});

		it('should not use _unmappedProperties when the room is a partial object', async () => {
			const appRoom = { ...RoomsMock.convertedData.GENERALPartialWithOptionalProps, _unmappedProperties_: { unmapped: 'property' } };
			const rocketchatRoom = await convertPartialRoom(appRoom);

			expect(rocketchatRoom).to.not.have.property('unmapped');
		});

		it('should use _unmappedProperties when converting a full room', async () => {
			const appRoom = { ...RoomsMock.convertedData.GENERAL, _unmappedProperties_: { unmapped: 'property' } };
			const rocketchatRoom = await roomConverter.convertAppRoom(appRoom, false);

			expect(rocketchatRoom).to.have.property('unmapped', 'property');
		});
	});
});
