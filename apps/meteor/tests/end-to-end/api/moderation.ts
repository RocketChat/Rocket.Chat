import { after, before, beforeEach, describe, it } from 'node:test';

import type { Credentials } from '@rocket.chat/api-client';
import type { IMessage, IModerationAudit, IModerationReport, IUser } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import type { Response } from 'supertest';

import { getCredentials, api, request, credentials } from '../../data/api-data';
import { sendSimpleMessage } from '../../data/chat.helper';
import { updatePermission } from '../../data/permissions.helper';
import { createRoom, deleteRoom } from '../../data/rooms.helper';
import { password } from '../../data/user';
import type { TestUser } from '../../data/users.helper';
import { createUser, deleteUser, login } from '../../data/users.helper';

const makeModerationApiRequest = async (
	url: 'moderation.reportUser' | 'moderation.user.reportsByUserId',
	method: 'get' | 'post',
	data?: any,
) => {
	let res: any;

	if (method === 'get') {
		res = await request.get(api(url)).set(credentials).query(data);
	} else if (method === 'post') {
		res = await request.post(api(url)).set(credentials).send(data);
	}

	return res.body;
};

const reportUser = (userId: string, reason: string) =>
	makeModerationApiRequest('moderation.reportUser', 'post', { userId, description: reason });

const getUsersReports = (userId: string) => makeModerationApiRequest('moderation.user.reportsByUserId', 'get', { userId });

describe('[Moderation]', () => {
	before((_t, done) => getCredentials(done));

	describe('[/moderation.reportsByUsers]', () => {
		it('should return an array of reports', async () => {
			await request
				.get(api('moderation.reportsByUsers'))
				.set(credentials)
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('reports').and.to.be.an('array');
				});
		});

		it('should return an array of reports even requested with count and offset params', async () => {
			await request
				.get(api('moderation.reportsByUsers'))
				.set(credentials)
				.query({
					count: 5,
					offset: 0,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('reports').and.to.be.an('array');
				});
		});

		it('should return an array of reports even requested with oldest param', async () => {
			await request
				.get(api('moderation.reportsByUsers'))
				.set(credentials)
				.query({
					oldest: new Date(),
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('reports').and.to.be.an('array');
				});
		});

		it('should return an array of reports even requested with latest param', async () => {
			await request
				.get(api('moderation.reportsByUsers'))
				.set(credentials)
				.query({
					latest: new Date(),
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('reports').and.to.be.an('array');
				});
		});
	});

	describe('[/moderation.userReports]', () => {
		it('should return an array of reports', async () => {
			await request
				.get(api('moderation.userReports'))
				.set(credentials)
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('reports').and.to.be.an('array');
				});
		});

		it('should return an array of reports even requested with count and offset params', async () => {
			await request
				.get(api('moderation.userReports'))
				.set(credentials)
				.query({
					count: 5,
					offset: 0,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('reports').and.to.be.an('array');
				});
		});

		it('should return an array of reports even requested with oldest param', async () => {
			await request
				.get(api('moderation.userReports'))
				.set(credentials)
				.query({
					oldest: new Date(),
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('reports').and.to.be.an('array');
				});
		});

		it('should return an array of reports even requested with latest param', async () => {
			await request
				.get(api('moderation.userReports'))
				.set(credentials)
				.query({
					latest: new Date(),
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('reports').and.to.be.an('array');
				});
		});
	});

	// test for testing out the moderation.dismissReports endpoint

	describe('[/moderation.dismissReports]', () => {
		let reportedMessage: IModerationAudit;
		let message: IMessage;

		// post a new message to the channel 'general' by sending a request to chat.postMessage
		before(async () => {
			await request
				.post(api('chat.sendMessage'))
				.set(credentials)
				.send({
					message: {
						rid: 'GENERAL',
						msg: 'Sample message 0',
					},
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					message = res.body.message;
				});
		});

		beforeEach(async () => {
			await request
				.post(api('chat.reportMessage'))
				.set(credentials)
				.send({
					messageId: message._id,
					description: 'sample report',
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});
		});

		beforeEach(async () => {
			await request
				.get(api('moderation.reportsByUsers'))
				.set(credentials)
				.query({
					count: 5,
					offset: 0,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('reports').and.to.be.an('array');
					reportedMessage = res.body.reports[0];
				});
		});

		after(async () => {
			await request
				.post(api('chat.delete'))
				.set(credentials)
				.send({
					roomId: 'GENERAL',
					msgId: message._id,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});
		});

		it('should hide reports of a user', async () => {
			await request
				.post(api('moderation.dismissReports'))
				.set(credentials)
				.send({
					userId: reportedMessage.userId,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});
		});

		it('should hide reports of a message', async () => {
			await request
				.post(api('moderation.dismissReports'))
				.set(credentials)
				.send({
					msgId: message._id,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});
		});

		it('should return an error when the userId && msgId is not provided', async () => {
			await request
				.post(api('moderation.dismissReports'))
				.set(credentials)
				.send({
					userId: '',
					msgId: '',
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('error').and.to.be.a('string');
				});
		});
	});

	describe('[/moderation.user.reportsByUserId]', () => {
		let reportedUser: IUser;

		before(async () => {
			reportedUser = await createUser();
			await reportUser(reportedUser._id, 'sample report');
		});

		after(async () => {
			await deleteUser(reportedUser);
		});

		it('should return an array of reports', async () => {
			await request
				.get(api('moderation.user.reportsByUserId'))
				.set(credentials)
				.query({
					userId: reportedUser._id,
					count: 5,
					offset: 0,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('reports').and.to.be.an('array').and.to.have.lengthOf(1);
				});
		});

		it('should return an error when the userId is not provided', async () => {
			await request
				.get(api('moderation.user.reportsByUserId'))
				.set(credentials)
				.query({
					userId: '',
					count: 5,
					offset: 0,
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('error');
					expect(res.body).to.have.property('errorType', 'error-invalid-params');
				});
		});
	});

	describe('[/moderation.dismissUserReports', () => {
		let reportedUser: IUser;

		before(async () => {
			reportedUser = await createUser();
			await reportUser(reportedUser._id, 'sample report');
		});

		after(async () => {
			await deleteUser(reportedUser);
		});

		it('should hide reports of a user', async () => {
			await request
				.post(api('moderation.dismissUserReports'))
				.set(credentials)
				.send({
					userId: reportedUser._id,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});

			await getUsersReports(reportedUser._id).then((res) => {
				expect(res.reports).to.have.lengthOf(0);
			});
		});

		it('should return an error when the userId is not provided', async () => {
			await request
				.post(api('moderation.dismissUserReports'))
				.set(credentials)
				.send({
					userId: '',
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('error').and.to.be.a('string');
				});
		});
	});

	// test for testing out the moderation.reports endpoint

	describe('[/moderation.reports]', () => {
		let message: IMessage;

		// post a new message to the channel 'general' by sending a request to chat.postMessage
		before(async () => {
			await request
				.post(api('chat.postMessage'))
				.set(credentials)
				.send({
					channel: 'general',
					text: 'messageId',
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('message').and.to.be.an('object');
					message = res.body.message;
				});
		});

		// create a reported message by sending a request to chat.reportMessage
		before(async () => {
			await request
				.post(api('chat.reportMessage'))
				.set(credentials)
				.send({
					messageId: message._id,
					description: 'sample report',
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});
		});

		after(async () => {
			await request
				.post(api('chat.delete'))
				.set(credentials)
				.send({
					roomId: 'GENERAL',
					msgId: message._id,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});
		});

		it('should return the reports for a message', async () => {
			await request
				.get(api('moderation.reports'))
				.set(credentials)
				.query({
					msgId: message._id,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('reports').and.to.be.an('array');
				});
		});

		it('should return an error when the msgId is not provided', async () => {
			await request
				.get(api('moderation.reports'))
				.set(credentials)
				.query({
					msgId: '',
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('error').and.to.be.a('string');
				});
		});
	});

	// test for testing out the moderation.reportInfo endpoint

	describe('[/moderation.reportInfo]', () => {
		let message: IMessage;
		let reportedMessage: IModerationReport;

		// post a new message to the channel 'general' by sending a request to chat.postMessage
		before(async () => {
			await request
				.post(api('chat.postMessage'))
				.set(credentials)
				.send({
					channel: 'general',
					text: 'messageId',
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('message').and.to.be.an('object');
					message = res.body.message;
				});
		});

		// create a reported message by sending a request to chat.reportMessage
		before(async () => {
			await request
				.post(api('chat.reportMessage'))
				.set(credentials)
				.send({
					messageId: message._id,
					description: 'sample report',
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});
		});

		// get the report information by sending a request to moderation.reports
		before(async () => {
			await request
				.get(api('moderation.reports'))
				.set(credentials)
				.query({
					msgId: message._id,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('reports').and.to.be.an('array');
					reportedMessage = res.body.reports[0];
				});
		});

		after(async () => {
			await request
				.post(api('chat.delete'))
				.set(credentials)
				.send({
					roomId: 'GENERAL',
					msgId: message._id,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});
		});

		it('should return the report information', async () => {
			await request
				.get(api('moderation.reportInfo'))
				.set(credentials)
				.query({
					reportId: reportedMessage._id,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('report').and.to.be.an('object');
					expect(res.body.report).to.have.property('_id', reportedMessage._id);
				});
		});

		it('should return an error when the reportId is not provided', async () => {
			await request
				.get(api('moderation.reportInfo'))
				.set(credentials)
				.query({
					reportId: '',
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('error').and.to.be.a('string');
				});
		});

		it('should return an error when the reportId is invalid', async () => {
			await request
				.get(api('moderation.reportInfo'))
				.set(credentials)
				.query({
					reportId: 'invalid',
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('error').and.to.be.a('string');
				});
		});

		it('should return an error when the reportId is not found', async () => {
			await request
				.get(api('moderation.reportInfo'))
				.set(credentials)
				.query({
					reportId: '123456789012345678901234',
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('error').and.to.be.a('string');
				});
		});
	});

	// test for testing out the moderation.user.reportedMessages endpoint

	describe('[/moderation.user.reportedMessages]', () => {
		let message: IMessage;
		let reportedMessage: IModerationReport;

		// post a new message to the channel 'general' by sending a request to chat.postMessage
		before(async () => {
			await request
				.post(api('chat.postMessage'))
				.set(credentials)
				.send({
					channel: 'general',
					text: 'messageId',
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('message').and.to.be.an('object');
					message = res.body.message;
				});
		});

		// create a reported message by sending a request to chat.reportMessage
		before(async () => {
			await request
				.post(api('chat.reportMessage'))
				.set(credentials)
				.send({
					messageId: message._id,
					description: 'sample report',
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});
		});

		// get the report information by sending a request to moderation.reports
		before(async () => {
			await request
				.get(api('moderation.reports'))
				.set(credentials)
				.query({
					msgId: message._id,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('reports').and.to.be.an('array');
					reportedMessage = res.body.reports[0];
				});
		});

		after(async () => {
			await request
				.post(api('chat.delete'))
				.set(credentials)
				.send({
					roomId: 'GENERAL',
					msgId: message._id,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});
		});

		it('should return the message history', async () => {
			await request
				.get(api('moderation.user.reportedMessages'))
				.set(credentials)
				.query({
					userId: reportedMessage.reportedBy._id,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('messages').and.to.be.an('array');
				});
		});

		it('should return an error when the userId is not provided', async () => {
			await request
				.get(api('moderation.user.reportedMessages'))
				.set(credentials)
				.query({
					userId: '',
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('error').and.to.be.a('string');
				});
		});
	});

	// test for testing out the moderation.user.deleteReportedMessages endpoint

	describe('[/moderation.user.deleteReportedMessages]', () => {
		let message: IMessage;
		let reportedMessage: IModerationReport;

		// post a new message to the channel 'general' by sending a request to chat.postMessage
		before(async () => {
			await request
				.post(api('chat.postMessage'))
				.set(credentials)
				.send({
					channel: 'general',
					text: 'messageId',
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('message').and.to.be.an('object');
					message = res.body.message;
				});
		});

		// create a reported message by sending a request to chat.reportMessage
		before(async () => {
			await request
				.post(api('chat.reportMessage'))
				.set(credentials)
				.send({
					messageId: message._id,
					description: 'sample report',
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});
		});

		// get the report information by sending a request to moderation.reports
		before(async () => {
			await request
				.get(api('moderation.reports'))
				.set(credentials)
				.query({
					msgId: message._id,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
					expect(res.body).to.have.property('reports').and.to.be.an('array');
					reportedMessage = res.body.reports[0];
				});
		});

		it('should delete the message history', async () => {
			await request
				.post(api('moderation.user.deleteReportedMessages'))
				.set(credentials)
				.send({
					userId: reportedMessage.reportedBy._id,
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});
		});

		it('should return an error when the userId is not provided', async () => {
			await request
				.post(api('moderation.user.deleteReportedMessages'))
				.set(credentials)
				.send({
					userId: '',
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('error').and.to.be.a('string');
				});
		});

		it('should delete all reported messages across multiple batches when count exceeds batch size', { timeout: 60000 }, async () => {
			const totalMessages = 105;
			const spamUser = await createUser();
			const spamCredentials = await login(spamUser.username, password);
			const room = (await createRoom({ type: 'c', name: `mod-bulk-delete-${Date.now()}`, members: [spamUser.username] })).body.channel;

			try {
				const messageIds: string[] = [];
				const seedBatchSize = 15;
				for (let start = 0; start < totalMessages; start += seedBatchSize) {
					const indices = Array.from({ length: Math.min(seedBatchSize, totalMessages - start) }, (_, idx) => start + idx);
					const batchIds = await Promise.all(
						indices.map(async (i) => {
							const msgRes = await sendSimpleMessage({
								roomId: room._id,
								text: `reported-spam-${i}`,
								userCredentials: spamCredentials,
							});
							const messageId = msgRes.body.message._id;

							await request
								.post(api('chat.reportMessage'))
								.set(credentials)
								.send({ messageId, description: `report-${i}` })
								.expect(200);

							return messageId;
						}),
					);
					messageIds.push(...batchIds);
				}

				await request
					.post(api('moderation.user.deleteReportedMessages'))
					.set(credentials)
					.send({ userId: spamUser._id, reason: 'bulk spam cleanup' })
					.expect('Content-Type', 'application/json')
					.expect(200)
					.expect((res: Response) => {
						expect(res.body).to.have.property('success', true);
					});

				await request
					.get(api('moderation.user.reportedMessages'))
					.set(credentials)
					.query({ userId: spamUser._id, count: 100 })
					.expect(200)
					.expect((res: Response) => {
						expect(res.body).to.have.property('total', 0);
					});

				await request
					.get(api('channels.messages'))
					.set(credentials)
					.query({ roomId: room._id, count: 100 })
					.expect(200)
					.expect((res: Response) => {
						expect(res.body.total).to.be.lessThan(100);
						const remaining = res.body.messages.filter((msg: IMessage) => messageIds.includes(msg._id));
						expect(remaining).to.have.lengthOf(0);
					});
			} finally {
				await deleteRoom({ type: 'c', roomId: room._id });
				await deleteUser(spamUser);
			}
		});
	});

	describe('[/moderation.reportUser]', () => {
		let userToBeReported: IUser;

		before(async () => {
			userToBeReported = await createUser();
		});

		after(async () => {
			await deleteUser(userToBeReported);
		});

		it('should report an user', async () => {
			await request
				.post(api('moderation.reportUser'))
				.set(credentials)
				.send({
					userId: userToBeReported?._id,
					description: 'sample report',
				})
				.expect('Content-Type', 'application/json')
				.expect(200)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', true);
				});
		});

		it('should fail to report an user if not provided description', async () => {
			await request
				.post(api('moderation.reportUser'))
				.set(credentials)
				.send({
					userId: userToBeReported?._id,
				})
				.expect('Content-Type', 'application/json')
				.expect(400)
				.expect((res: Response) => {
					expect(res.body).to.have.property('success', false);
					expect(res.body).to.have.property('error');
					expect(res.body).to.have.property('errorType', 'error-invalid-params');
				});
		});
	});
});

describe('[Moderation permissions]', () => {
	let author: TestUser<IUser>;
	let moderator: TestUser<IUser>;
	let moderatorCredentials: Credentials;
	let roomId: string;
	let dismissedMessage: IMessage;
	let deletedMessage: IMessage;
	let reportId: string;

	const reportMessage = (messageId: string) =>
		request.post(api('chat.reportMessage')).set(credentials).send({ messageId, description: 'permission test' }).expect(200);

	const readQueries = {
		'moderation.reportsByUsers': () => ({}),
		'moderation.userReports': () => ({}),
		'moderation.user.reportedMessages': () => ({ userId: author._id }),
		'moderation.user.reportsByUserId': () => ({ userId: author._id }),
		'moderation.reports': () => ({ msgId: dismissedMessage._id }),
		'moderation.reportInfo': () => ({ reportId }),
	} as const;

	const readRoutes = Object.keys(readQueries) as (keyof typeof readQueries)[];

	const read = (route: keyof typeof readQueries) => request.get(api(route)).set(moderatorCredentials).query(readQueries[route]());

	before((_t, done) => getCredentials(done));

	before(async () => {
		author = await createUser();
		moderator = await createUser();
		moderatorCredentials = await login(moderator.username, password);

		const room = await createRoom({ type: 'c', name: `moderation-permissions-${Date.now()}`, members: [author.username] });
		roomId = room.body.channel._id;

		const authorCredentials = await login(author.username, password);
		dismissedMessage = (await sendSimpleMessage({ roomId, userCredentials: authorCredentials })).body.message;
		deletedMessage = (await sendSimpleMessage({ roomId, userCredentials: authorCredentials })).body.message;

		await reportMessage(dismissedMessage._id);
		await reportMessage(deletedMessage._id);
		await request
			.post(api('moderation.reportUser'))
			.set(credentials)
			.send({ userId: author._id, description: 'permission test' })
			.expect(200);

		const reports = await request.get(api('moderation.reports')).set(credentials).query({ msgId: dismissedMessage._id }).expect(200);
		reportId = reports.body.reports[0]._id;
	});

	after(async () => {
		await deleteRoom({ type: 'c', roomId });
		await deleteUser(author);
		await deleteUser(moderator);
	});

	describe('without view-moderation-console', () => {
		readRoutes.forEach((route) => {
			it(`should refuse ${route}`, async () => {
				await read(route).expect(403);
			});
		});
	});

	describe('with view-moderation-console and without manage-moderation-actions', () => {
		before(() => updatePermission('view-moderation-console', ['admin', 'user']));

		after(() => updatePermission('view-moderation-console', ['admin']));

		readRoutes.forEach((route) => {
			it(`should answer ${route}`, async () => {
				await read(route).expect(200);
			});
		});

		it('should refuse moderation.dismissReports and keep the message reports', async () => {
			await request.post(api('moderation.dismissReports')).set(moderatorCredentials).send({ msgId: dismissedMessage._id }).expect(403);

			const res = await request.get(api('moderation.reports')).set(credentials).query({ msgId: dismissedMessage._id }).expect(200);
			expect(res.body.total).to.equal(1);
		});

		it('should refuse moderation.dismissUserReports and keep the user reports', async () => {
			await request.post(api('moderation.dismissUserReports')).set(moderatorCredentials).send({ userId: author._id }).expect(403);

			const res = await request.get(api('moderation.user.reportsByUserId')).set(credentials).query({ userId: author._id }).expect(200);
			expect(res.body.total).to.equal(1);
		});

		it('should refuse moderation.user.deleteReportedMessages and keep the messages', async () => {
			await request.post(api('moderation.user.deleteReportedMessages')).set(moderatorCredentials).send({ userId: author._id }).expect(403);

			await request.get(api('chat.getMessage')).set(credentials).query({ msgId: deletedMessage._id }).expect(200);
		});
	});

	describe('with manage-moderation-actions and without view-moderation-console', () => {
		before(() => updatePermission('manage-moderation-actions', ['admin', 'user']));

		after(() => updatePermission('manage-moderation-actions', ['admin']));

		it('should answer moderation.dismissReports', async () => {
			await request.post(api('moderation.dismissReports')).set(moderatorCredentials).send({ msgId: dismissedMessage._id }).expect(200);
		});

		it('should answer moderation.user.deleteReportedMessages', async () => {
			await request.post(api('moderation.user.deleteReportedMessages')).set(moderatorCredentials).send({ userId: author._id }).expect(200);
		});

		it('should answer moderation.dismissUserReports', async () => {
			await request.post(api('moderation.dismissUserReports')).set(moderatorCredentials).send({ userId: author._id }).expect(200);
		});
	});
});
