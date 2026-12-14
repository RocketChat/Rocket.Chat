import { after, before, describe, it } from 'node:test';

import type { Credentials } from '@rocket.chat/api-client';
import type { ILivechatDepartment, ILivechatVisitor, IOmnichannelRoom, ISetting, IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { getCredentials, api, request, credentials } from '../../data/api-data';
import { createDepartmentWithAnOnlineAgent, deleteDepartment } from '../../data/livechat/department';
import {
	closeOmnichannelRoom,
	createAgent,
	createDepartment,
	createLivechatRoom,
	createVisitor,
	deleteVisitor,
	fetchMessages,
	getLivechatRoomInfo,
	startANewLivechatRoomAndTakeIt,
} from '../../data/livechat/rooms';
import { sleep } from '../../data/livechat/utils';
import { getLivechatVisitorByToken } from '../../data/livechat/visitor';
import { getSettingValueById, updatePermission, updateSetting } from '../../data/permissions.helper';
import { password } from '../../data/user';
import type { TestUser } from '../../data/users.helper';
import { createUser, deleteUser, login } from '../../data/users.helper';

describe('LIVECHAT - Integrations', () => {
	before((_t, done) => getCredentials(done));

	before(async () => {
		await updateSetting('Livechat_enabled', true);
	});

	describe('livechat/integrations.settings', () => {
		it('should return an "unauthorized error" when the user does not have the necessary permission', async () => {
			await updatePermission('view-livechat-manager', []);
			await request.get(api('livechat/integrations.settings')).set(credentials).expect('Content-Type', 'application/json').expect(403);
		});
		it('should return an array of settings', (_t, done) => {
			updatePermission('view-livechat-manager', ['admin'])
				.then(async () => {
					const res = await request
						.get(api('livechat/integrations.settings'))
						.set(credentials)
						.expect('Content-Type', 'application/json')
						.expect(200);
					expect(res.body).to.have.property('success', true);
					expect(res.body.settings).to.be.an('array');
					const settingIds = res.body.settings.map((setting: ISetting) => setting._id);
					expect(settingIds).to.include.members([
						'Livechat_webhookUrl',
						'Livechat_secret_token',
						'Livechat_http_timeout',
						'Livechat_webhook_on_start',
						'Livechat_webhook_on_close',
						'Livechat_webhook_on_chat_taken',
						'Livechat_webhook_on_chat_queued',
						'Livechat_webhook_on_forward',
						'Livechat_webhook_on_offline_msg',
						'Livechat_webhook_on_visitor_message',
						'Livechat_webhook_on_agent_message',
					]);
				})
				.then(done)
				.catch(done);
		});
	});

	describe('Incoming SMS', () => {
		const mediaServerUrl = process.env.WEBHOOK_TEST_URL || 'https://httpbin.org';
		const visitors: ILivechatVisitor[] = [];
		const departments: ILivechatDepartment[] = [];
		const agents: IUser[] = [];
		let previousSsrfAllowlist: Awaited<ReturnType<typeof getSettingValueById>>;

		const createSmsVisitor = async () => {
			const visitor = await createVisitor(undefined, undefined, undefined, `+1555${Math.floor(Math.random() * 10000000)}`);
			visitors.push(visitor);
			return visitor;
		};

		const createSmsDepartment = async () => {
			const { department, agent } = await createDepartmentWithAnOnlineAgent();
			departments.push(department);
			agents.push(agent.user);
			return department;
		};

		const sendSms = (
			from: string,
			fields: Record<string, string> = {},
			query: Record<string, string> = { department: departments[0]._id },
		) =>
			request
				.post(api('livechat/sms-incoming/twilio'))
				.query(query)
				.type('form')
				.send({ From: from, To: '+15550000000', Body: 'Hello', ...fields })
				.expect('Content-Type', 'text/xml')
				.expect(200);

		const getSmsRoom = async (visitor: ILivechatVisitor) => {
			const roomId = (await getLivechatVisitorByToken(visitor.token)).lastChat?._id;
			expect(roomId).to.be.a('string');
			return getLivechatRoomInfo(roomId as string);
		};

		before(async () => {
			previousSsrfAllowlist = await getSettingValueById('SSRF_Allowlist');
			await Promise.all([
				updateSetting('SMS_Enabled', true),
				updateSetting('SMS_Service', ''),
				updateSetting('SSRF_Allowlist', new URL(mediaServerUrl).hostname),
				updateSetting('Omnichannel_enable_department_removal', true),
				createSmsDepartment(),
			]);
		});

		after(async () => {
			try {
				await Promise.all(
					visitors.map(async (visitor) => {
						const roomId = (await getLivechatVisitorByToken(visitor.token)).lastChat?._id;
						if (roomId) {
							await closeOmnichannelRoom(roomId);
						}
					}),
				);
				await Promise.all([
					...visitors.map((visitor) => deleteVisitor(visitor.token)),
					...departments.map((department) => deleteDepartment(department._id)),
					...agents.map((agent) => deleteUser(agent)),
				]);
			} finally {
				await Promise.all([
					updateSetting('Omnichannel_enable_department_removal', false),
					updateSetting('SMS_Default_Omnichannel_Department', ''),
					updateSetting('SMS_Service', 'twilio'),
					updateSetting('SSRF_Allowlist', previousSsrfAllowlist ?? ''),
				]);
			}
		});

		// Twilio sends the body as a x-www-form-urlencoded, the tests should do the same
		describe('POST livechat/sms-incoming/:service', () => {
			it('should throw an error if SMS is disabled', async () => {
				await updateSetting('SMS_Enabled', false);
				await request
					.post(api('livechat/sms-incoming/twilio'))
					.set(credentials)
					.send('from=%2B123456789&body=Hello')
					.expect('Content-Type', 'application/json')
					.expect(400);
			});

			it('should return an error when SMS service is not configured', async () => {
				await updateSetting('SMS_Enabled', true);
				await request
					.post(api('livechat/sms-incoming/twilio'))
					.set(credentials)
					.send('From=%2B123456789&To=%2B123456789&Body=Hello')
					.expect('Content-Type', 'application/json')
					.expect(400);
			});

			it('should return headers and <Response> as body on success', async () => {
				await updateSetting('SMS_Service', 'twilio');
				const visitor = await createSmsVisitor();

				const response = await sendSms(visitor.phone?.[0].phoneNumber as string);

				expect(response).to.have.property('text', '<Response></Response>');
				expect(await getSmsRoom(visitor)).to.have.nested.property('source.type', 'sms');
			});

			it('should put the next SMS of the same visitor in their open room', async () => {
				const visitor = await createSmsVisitor();
				const from = visitor.phone?.[0].phoneNumber as string;

				await sendSms(from, { Body: 'first' });
				const { _id: roomId } = await getSmsRoom(visitor);
				await sendSms(from, { Body: 'second' });

				expect((await getSmsRoom(visitor))._id).to.equal(roomId);
				const messages = await fetchMessages(roomId, visitor.token);
				expect(messages.map(({ msg }) => msg)).to.include.members(['first', 'second']);
			});

			it('should open the room in the department given by id', async () => {
				const department = await createSmsDepartment();
				const visitor = await createSmsVisitor();

				await sendSms(visitor.phone?.[0].phoneNumber as string, {}, { department: department._id });

				expect(await getSmsRoom(visitor)).to.have.property('departmentId', department._id);
			});

			it('should open the room in the department given by name', async () => {
				const department = await createDepartment([{ agentId: agents[0]._id }], `sms-department-${Date.now()}`);
				departments.push(department);
				const visitor = await createSmsVisitor();

				await sendSms(visitor.phone?.[0].phoneNumber as string, {}, { department: department.name });

				expect(await getSmsRoom(visitor)).to.have.property('departmentId', department._id);
			});

			it('should open the room in the default SMS department when the given department does not exist', async () => {
				const [defaultDepartment] = departments;
				await updateSetting('SMS_Default_Omnichannel_Department', defaultDepartment._id);
				const visitor = await createSmsVisitor();

				await sendSms(visitor.phone?.[0].phoneNumber as string, {}, { department: 'unknown-department' });

				expect(await getSmsRoom(visitor)).to.have.property('departmentId', defaultDepartment._id);
			});

			it('should still open the room when SMS_Default_Omnichannel_Department does not exist', async () => {
				await updateSetting('SMS_Default_Omnichannel_Department', 'unknown-department');
				const visitor = await createSmsVisitor();

				await sendSms(visitor.phone?.[0].phoneNumber as string, {}, {});

				expect(await getSmsRoom(visitor)).to.have.property('open', true);
				await updateSetting('SMS_Default_Omnichannel_Department', '');
			});

			it('should attach image, audio, video and other media as the matching attachment type', async () => {
				const visitor = await createSmsVisitor();
				const from = visitor.phone?.[0].phoneNumber as string;
				const mediaUrls = {
					'image/png': `${mediaServerUrl}/image/png`,
					'audio/mpeg': `${mediaServerUrl}/bytes/16`,
					'video/mp4': `${mediaServerUrl}/bytes/16`,
					'application/pdf': `${mediaServerUrl}/bytes/16`,
				};

				for await (const [contentType, url] of Object.entries(mediaUrls)) {
					await sendSms(from, { Body: contentType, NumMedia: '1', MediaUrl0: url, MediaContentType0: contentType });
				}

				const messages = await fetchMessages((await getSmsRoom(visitor))._id, visitor.token);
				const attachmentOf = (body: string) => messages.find(({ msg }) => msg === body)?.attachments?.[0];
				expect(attachmentOf('image/png')).to.include({ image_type: 'image/png' }).and.to.have.property('image_url');
				expect(attachmentOf('audio/mpeg')).to.include({ audio_type: 'audio/mpeg' }).and.to.have.property('audio_url');
				expect(attachmentOf('video/mp4')).to.include({ video_type: 'video/mp4' }).and.to.have.property('video_url');
				expect(attachmentOf('application/pdf')).to.include({ type: 'file', title_link_download: true }).and.to.have.property('title_link');
			});

			it('should deliver the text with an upload failed attachment when the media download fails', async () => {
				const visitor = await createSmsVisitor();

				await sendSms(visitor.phone?.[0].phoneNumber as string, {
					Body: 'media is gone',
					NumMedia: '1',
					MediaUrl0: `${mediaServerUrl}/status/404`,
					MediaContentType0: 'image/png',
				});

				const messages = await fetchMessages((await getSmsRoom(visitor))._id, visitor.token);
				const message = messages.find(({ msg }) => msg === 'media is gone');
				expect(message?.attachments).to.have.lengthOf(1);
				expect(message?.attachments?.[0]).to.include({ title: 'Attachment upload failed' });
			});
		});
	});

	describe('Livechat - Webhooks', () => {
		const webhookUrl = process.env.WEBHOOK_TEST_URL || 'https://httpbin.org';

		describe('livechat/webhook.test', () => {
			it('should fail when user doesnt have view-livechat-webhooks permission', async () => {
				await updatePermission('view-livechat-webhooks', []);
				const response = await request.post(api('livechat/webhook.test')).set(credentials).expect(403);
				expect(response.body).to.have.property('success', false);
			});
			it('should fail if setting Livechat_webhookUrl is not set', async () => {
				await updateSetting('Livechat_webhookUrl', '');
				await updatePermission('view-livechat-webhooks', ['admin', 'livechat-manager']);
				const response = await request.post(api('livechat/webhook.test')).set(credentials).expect(400);
				expect(response.body).to.have.property('success', false);
			});
			it('should return true if webhook test went good', async () => {
				await updateSetting('Livechat_webhookUrl', `${webhookUrl}/status/200`);
				const response = await request.post(api('livechat/webhook.test')).set(credentials).expect(200);
				expect(response.body.success).to.be.true;
			});
			it('should fail if webhook test went bad', async () => {
				await updateSetting('Livechat_webhookUrl', `${webhookUrl}/status/400`);
				await request.post(api('livechat/webhook.test')).set(credentials).expect(400);
			});
		});

		describe('Webhook notifications', () => {
			const visitorsToDelete: ILivechatVisitor[] = [];
			const roomsToClose: IOmnichannelRoom[] = [];

			before(async () => {
				await updateSetting('Livechat_webhookUrl', `${webhookUrl}/anything`);
				await updateSetting('Livechat_Routing_Method', 'Manual_Selection');
				await createAgent();
			});
			after(async () => {
				await Promise.allSettled(roomsToClose.map((room) => closeOmnichannelRoom(room._id)));
				await Promise.allSettled(visitorsToDelete.map((visitor) => deleteVisitor(visitor.token)));
				await updateSetting('Livechat_webhookUrl', '');
				await updateSetting('Livechat_Routing_Method', 'Auto_Selection');
				await updateSetting('Livechat_webhook_on_start', false);
				await updateSetting('Livechat_webhook_on_close', false);
				await updateSetting('Livechat_webhook_on_chat_taken', false);
				await updateSetting('Livechat_webhook_on_chat_queued', false);
			});

			it('should send a notification on chat start', async () => {
				await updateSetting('Livechat_webhook_on_start', true);

				const { room, visitor } = await startANewLivechatRoomAndTakeIt();
				roomsToClose.push(room);
				visitorsToDelete.push(visitor);
				await sleep(1000);

				const roomInfo = await getLivechatRoomInfo(room._id);

				expect(roomInfo.crmData).to.be.an('string');
				expect(JSON.parse(roomInfo.crmData as string))
					.to.have.property('json')
					.that.has.property('type', 'LivechatSessionStart');
				await updateSetting('Livechat_webhook_on_start', false);
			});
			it('should send a notification on chat taken', async () => {
				await updateSetting('Livechat_webhook_on_chat_taken', true);

				const { room, visitor } = await startANewLivechatRoomAndTakeIt();
				roomsToClose.push(room);
				visitorsToDelete.push(visitor);
				await sleep(1000);

				const roomInfo = await getLivechatRoomInfo(room._id);

				expect(roomInfo.crmData).to.be.an('string');
				expect(JSON.parse(roomInfo.crmData as string))
					.to.have.property('json')
					.that.has.property('type', 'LivechatSessionTaken');
				await updateSetting('Livechat_webhook_on_chat_taken', false);
			});
			let queuedRoom: IOmnichannelRoom;
			let queuedVisitor: ILivechatVisitor;
			it('should send a notification on chat queued', async () => {
				await updateSetting('Livechat_webhook_on_chat_queued', true);

				queuedVisitor = await createVisitor();
				queuedRoom = await createLivechatRoom(queuedVisitor.token);
				roomsToClose.push(queuedRoom);
				visitorsToDelete.push(queuedVisitor);
				await sleep(1000);

				const roomInfo = await getLivechatRoomInfo(queuedRoom._id);

				expect(roomInfo.crmData).to.be.an('string');
				expect(JSON.parse(roomInfo.crmData as string))
					.to.have.property('json')
					.that.has.property('type', 'LivechatSessionQueued');
				await updateSetting('Livechat_webhook_on_chat_queued', false);
			});
			it('should send a notification on chat close', async () => {
				await updateSetting('Livechat_webhook_on_close', true);

				await closeOmnichannelRoom(queuedRoom._id);
				const idx = roomsToClose.indexOf(queuedRoom);
				if (idx > -1) {
					roomsToClose.splice(idx, 1);
				}

				await sleep(1000);

				const roomInfo = await getLivechatRoomInfo(queuedRoom._id);

				expect(roomInfo.crmData).to.be.an('string');
				expect(JSON.parse(roomInfo.crmData as string))
					.to.have.property('json')
					.that.has.property('type', 'LivechatSession');
				await updateSetting('Livechat_webhook_on_close', false);
			});
		});
	});

	describe('omnichannel/integrations', () => {
		describe('POST', () => {
			it('should update the integration settings if the required parameters are provided', async () => {
				const response = await request
					.post(api('omnichannel/integrations'))
					.set(credentials)
					.send({
						LivechatWebhookUrl: 'http://localhost:8080',
						LivechatSecretToken: 'asdfasdf',
						LivechatHttpTimeout: 3000,
						LivechatWebhookOnStart: false,
						LivechatWebhookOnClose: false,
						LivechatWebhookOnChatTaken: false,
						LivechatWebhookOnChatQueued: false,
						LivechatWebhookOnForward: false,
						LivechatWebhookOnOfflineMsg: false,
						LivechatWebhookOnVisitorMessage: false,
						LivechatWebhookOnAgentMessage: false,
					})
					.expect(200);
				expect(response.body).to.have.property('success', true);
			});
			it('should fail if a wrong type is provided', async () => {
				const response = await request
					.post(api('omnichannel/integrations'))
					.set(credentials)
					.send({
						LivechatWebhookUrl: 8000,
					})
					.expect('Content-Type', 'application/json')
					.expect(200);
				expect(response.body).to.have.property('success', true);
			});
			it('should fail if a wrong setting is provided', async () => {
				const response = await request
					.post(api('omnichannel/integrations'))
					.set(credentials)
					.send({
						LivechatWebhook_url: 'http://localhost:8000',
					})
					.expect(400);
				expect(response.body).to.have.property('success', false);
			});
		});
	});
});

describe('LIVECHAT - Integrations without view-livechat-manager', () => {
	let user: TestUser<IUser>;
	let userCredentials: Credentials;

	before((_t, done) => getCredentials(done));

	before(async () => {
		user = await createUser();
		userCredentials = await login(user.username, password);
	});

	after(() => deleteUser(user));

	it('should refuse omnichannel/integrations and keep the webhook URL', async () => {
		const previous = await request.get(api('settings/Livechat_webhookUrl')).set(credentials).expect(200);

		await request
			.post(api('omnichannel/integrations'))
			.set(userCredentials)
			.send({ LivechatWebhookUrl: 'http://refused.test' })
			.expect(403);

		const current = await request.get(api('settings/Livechat_webhookUrl')).set(credentials).expect(200);
		expect(current.body.value).to.equal(previous.body.value);
	});
});
