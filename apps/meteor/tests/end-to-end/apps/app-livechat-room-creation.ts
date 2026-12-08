import { after, before, describe, it } from 'node:test';

import type { App, ILivechatAgent, ILivechatVisitor } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { api, credentials, getCredentials, request } from '../../data/api-data';
import { appLivechatRoomCreationTest } from '../../data/apps/app-packages';
import { apps } from '../../data/apps/apps-data';
import { cleanupApps, installLocalTestPackage } from '../../data/apps/helper';
import { closeOmnichannelRoom, createAgent, createVisitor, deleteVisitor, makeAgentAvailable } from '../../data/livechat/rooms';
import { getSettingValueById, updateSetting } from '../../data/permissions.helper';
import { IS_EE } from '../../e2e/config/constants';

(IS_EE ? describe : describe.skip)('Apps - livechat room creation with custom fields', () => {
	let app: App;
	let agent: ILivechatAgent;
	const visitors: ILivechatVisitor[] = [];
	let settingLivechatEnabled: boolean;
	const createdRoomIds: string[] = [];

	before((_t, done) => getCredentials(done));

	before(async () => {
		settingLivechatEnabled = (await getSettingValueById('Livechat_enabled')) as boolean;
		await updateSetting('Livechat_enabled', true);
		agent = await createAgent();
		await makeAgentAvailable();
		app = await installLocalTestPackage(appLivechatRoomCreationTest);
	});

	after(async () => {
		try {
			// Rooms are closed before their visitors are deleted.
			const results = [
				...(await Promise.allSettled([cleanupApps(), ...createdRoomIds.map((roomId) => closeOmnichannelRoom(roomId))])),
				...(await Promise.allSettled(visitors.map((visitor) => deleteVisitor(visitor.token)))),
			];
			const failures = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');

			if (failures.length) {
				throw new AggregateError(
					failures.map(({ reason }) => reason),
					'Livechat room creation cleanup failed',
				);
			}
		} finally {
			if (settingLivechatEnabled !== undefined) {
				await updateSetting('Livechat_enabled', settingLivechatEnabled);
			}
		}
	});

	const createRoomThroughApp = async (body: { customFields?: Record<string, unknown> }) => {
		// A visitor can have only one open room, so each room gets its own visitor.
		const visitor = await createVisitor();
		visitors.push(visitor);

		const response = await request
			.post(apps(`/public/${app.id}/create-livechat-room`))
			.set(credentials)
			.send({ visitorToken: visitor.token, agentId: agent._id, ...body });

		expect(response.status, response.text).to.equal(200);
		createdRoomIds.push(response.body.roomId);

		return response.body as { roomId: string; customFields: Record<string, unknown> | null };
	};

	const getRoom = async (roomId: string) => {
		const response = await request.get(api('rooms.info')).set(credentials).query({ roomId }).expect(200);

		return response.body.room;
	};

	it('should store the custom fields the app passes on the created room', async () => {
		const customFields = { orderId: `order-${Date.now()}`, priority: 2 };

		const { roomId } = await createRoomThroughApp({ customFields });
		const room = await getRoom(roomId);

		expect(room).to.have.property('t', 'l');
		expect(room).to.have.nested.property('source.id', app.id);
		expect(room.customFields).to.deep.equal(customFields);
	});

	it('should return the custom fields to the app on the room createRoom resolves with', async () => {
		const customFields = { orderId: `order-${Date.now()}` };

		const { customFields: returnedCustomFields } = await createRoomThroughApp({ customFields });

		expect(returnedCustomFields).to.deep.equal(customFields);
	});

	it('should create the room without custom fields when the app passes none', async () => {
		const { roomId } = await createRoomThroughApp({});
		const room = await getRoom(roomId);

		expect(room).to.have.property('t', 'l');
		expect(room).to.not.have.property('customFields');
	});
});
