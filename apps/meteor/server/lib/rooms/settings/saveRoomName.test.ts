import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IRoom, IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

class ClientSafeError extends Error {
	constructor(
		public error: string,
		reason?: string,
	) {
		super(reason);
	}
}

const modelsMock = {
	Rooms: {
		findOneById: sinon.stub(),
		setNameById: sinon.stub(),
		setFnameById: sinon.stub(),
	},
	Subscriptions: {
		updateNameAndAlertByRoomId: sinon.stub(),
		updateFnameByRoomId: sinon.stub(),
	},
	Integrations: {
		updateRoomName: sinon.stub(),
	},
};

const checkUsernameAvailabilityMock = sinon.stub();
const getValidRoomNameMock = sinon.stub();
const saveSystemMessageMock = sinon.stub();

const user = { _id: 'user-id', username: 'user' } as IUser;
const team = { _id: 'room-id', t: 'c', name: 'test-team', fname: 'test team', teamMain: true } as IRoom;

let saveRoomName: typeof import('./saveRoomName').saveRoomName;

describe('saveRoomName', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', {
			exports: {
				ClientSafeError,
				Message: { saveSystemMessage: saveSystemMessageMock },
				Room: { beforeNameChange: async () => undefined },
			},
		});
		mock.module('../../callbacks', { exports: { callbacks: { run: async () => undefined } } });
		mock.module('../../notifyListener', {
			exports: { notifyOnIntegrationChangedByChannels: () => undefined, notifyOnSubscriptionChangedByRoomId: () => undefined },
		});
		mock.module('../../users/checkUsernameAvailability', { exports: { checkUsernameAvailability: checkUsernameAvailabilityMock } });
		mock.module('../../utils/lib/getValidRoomName', { exports: { getValidRoomName: getValidRoomNameMock } });
		mock.module('../roomCoordinator', {
			exports: { roomCoordinator: { getRoomDirectives: () => ({ preventRenaming: () => false }) } },
		});
		({ saveRoomName } = await import('./saveRoomName'));

		mockModel('Rooms', modelsMock.Rooms);
		mockModel('Subscriptions', modelsMock.Subscriptions);
		mockModel('Integrations', modelsMock.Integrations);
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		for (const model of Object.values(modelsMock)) {
			for (const stub of Object.values(model)) {
				stub.reset();
			}
		}
		checkUsernameAvailabilityMock.reset();
		getValidRoomNameMock.reset();
		saveSystemMessageMock.reset();

		modelsMock.Rooms.findOneById.resolves(team);
		modelsMock.Rooms.setNameById.resolves({ modifiedCount: 1 });
		modelsMock.Subscriptions.updateNameAndAlertByRoomId.resolves({ modifiedCount: 1 });
		// A team's own name is never available, whatever its case: the team holds it.
		checkUsernameAvailabilityMock.callsFake(async (name: string) => name.toLowerCase() !== team.name?.toLowerCase());
	});

	it('should leave a team alone when it is saved with its current display name', async () => {
		getValidRoomNameMock.resolves('test-team');

		const result = await saveRoomName(team._id, 'test team', user);

		expect(result).to.be.undefined;
		expect(modelsMock.Rooms.setNameById.called).to.be.false;
		expect(saveSystemMessageMock.called).to.be.false;
	});

	it("should change a team's display name when its handle stays the same", async () => {
		getValidRoomNameMock.resolves('test-team');

		const result = await saveRoomName(team._id, 'Test team!', user);

		expect(result).to.equal('Test team!');
		expect(modelsMock.Rooms.setNameById.calledOnceWith(team._id, 'test-team', 'Test team!')).to.be.true;
	});

	it('should leave a team alone when its handle differs from the slug of its display name only in case', async () => {
		modelsMock.Rooms.findOneById.resolves({ ...team, name: 'komanda-sit', fname: 'Komanda SIT' });
		checkUsernameAvailabilityMock.callsFake(async (name: string) => name.toLowerCase() !== 'komanda-sit');
		getValidRoomNameMock.resolves('Komanda-SIT');

		const result = await saveRoomName(team._id, 'Komanda SIT', user);

		expect(result).to.be.undefined;
		expect(modelsMock.Rooms.setNameById.called).to.be.false;
	});

	it("should change a team's display name when its handle changes only in case", async () => {
		modelsMock.Rooms.findOneById.resolves({ ...team, name: 'komanda-sit', fname: 'Komanda SIT' });
		checkUsernameAvailabilityMock.callsFake(async (name: string) => name.toLowerCase() !== 'komanda-sit');
		getValidRoomNameMock.resolves('Komanda-SIT');

		const result = await saveRoomName(team._id, 'Komanda SIT!', user);

		expect(result).to.equal('Komanda SIT!');
		expect(modelsMock.Rooms.setNameById.calledOnceWith(team._id, 'Komanda-SIT', 'Komanda SIT!')).to.be.true;
	});

	it('should rename a team to an available name', async () => {
		getValidRoomNameMock.resolves('new-team');

		const result = await saveRoomName(team._id, 'new team', user);

		expect(result).to.equal('new team');
		expect(checkUsernameAvailabilityMock.calledOnceWith('new-team', 'room')).to.be.true;
		expect(modelsMock.Rooms.setNameById.calledOnceWith(team._id, 'new-team', 'new team')).to.be.true;
	});

	it('should refuse a name another room, team or user holds', async () => {
		getValidRoomNameMock.resolves('taken');
		checkUsernameAvailabilityMock.resolves(false);

		await expect(saveRoomName(team._id, 'taken', user)).to.be.rejectedWith("A room, team or user with name 'taken' already exists");
		expect(modelsMock.Rooms.setNameById.called).to.be.false;
	});
});
