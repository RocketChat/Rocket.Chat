import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const models = {
	Messages: { findOneById: sinon.stub(), findOneBySlackBotIdAndSlackTs: sinon.stub() },
	Users: { findOneById: sinon.stub() },
};
const settingsGet = sinon.stub();
const fileStore = { insert: sinon.stub() };
const parseFileIntoMessageAttachments = sinon.stub();
const deleteMessage = sinon.stub();
const updateMessage = sinon.stub();
const slackLogger = { debug: sinon.stub(), error: sinon.stub(), info: sinon.stub() };

let SlackAdapter: typeof import('./SlackAdapter').default;

const rocketChannel = { _id: 'room1' };
const rocketUser = { _id: 'user1', username: 'alice' };

const createSlackFile = (id: string, overrides: Record<string, unknown> = {}) => ({
	id,
	name: `${id}.png`,
	mimetype: 'image/png',
	size: 10,
	url_private_download: `https://files.slack.com/files-pri/T1-${id}/download/${id}.png`,
	permalink: `https://team.slack.com/files/U1/${id}/${id}.png`,
	...overrides,
});

const createSlackMessage = (files: Record<string, unknown>[], text = '') => ({
	type: 'message',
	subtype: 'file_share',
	channel: 'C1',
	user: 'U1',
	ts: '1700000000.000100',
	text,
	files,
});

describe('SlackAdapter', () => {
	describe('processFileShare', () => {
		let adapter: any;
		let rocket: Record<string, sinon.SinonStub>;
		let downloadFile: sinon.SinonStub;

		before(async () => {
			mockModel('Messages', models.Messages);
			mockModel('Users', models.Users);
			mock.module('@slack/bolt', { exports: { App: class {} } });
			mock.module('@slack/rtm-api', { exports: { RTMClient: class {} } });
			mock.module('./SlackAPI', { exports: { SlackAPI: class {} } });
			mock.module('./logger', { exports: { slackLogger } });
			mock.module('../../lib/media/file-upload', { exports: { FileUpload: { getStore: () => fileStore } } });
			mock.module('../../lib/messages/deleteMessage', { exports: { deleteMessage } });
			mock.module('../../lib/messages/sendMessage', { exports: { sendMessage: sinon.stub() } });
			mock.module('../../lib/messages/updateMessage', { exports: { updateMessage } });
			mock.module('../../lib/messaging/reactions/setReaction', { exports: { executeSetReaction: sinon.stub() } });
			mock.module('../../lib/rooms/addUserToRoom', { exports: { addUserToRoom: sinon.stub() } });
			mock.module('../../lib/rooms/archiveRoom', { exports: { archiveRoom: sinon.stub() } });
			mock.module('../../lib/rooms/removeUserFromRoom', { exports: { removeUserFromRoom: sinon.stub() } });
			mock.module('../../lib/rooms/settings', { exports: { saveRoomName: sinon.stub(), saveRoomTopic: sinon.stub() } });
			mock.module('../../lib/rooms/unarchiveRoom', { exports: { unarchiveRoom: sinon.stub() } });
			mock.module('../../lib/utils/getURL', { exports: { getWorkspaceURL: sinon.stub() } });
			mock.module('../../lib/utils/getUserAvatarURL', { exports: { getUserAvatarURL: sinon.stub() } });
			mock.module('../../meteor-methods/messages/sendFileMessage', { exports: { parseFileIntoMessageAttachments } });
			mock.module('../../settings', { exports: { settings: { get: settingsGet } } });
			SlackAdapter = (await import('./SlackAdapter')).default;
		});
		after(() => mock.restoreAll());

		beforeEach(() => {
			for (const stub of [
				models.Messages.findOneById,
				models.Messages.findOneBySlackBotIdAndSlackTs,
				models.Users.findOneById,
				settingsGet,
				fileStore.insert,
				parseFileIntoMessageAttachments,
				deleteMessage,
				updateMessage,
				slackLogger.error,
			]) {
				stub.reset();
			}
			settingsGet.withArgs('SlackBridge_FileUpload_Enabled').returns(true);
			settingsGet.withArgs('FileUpload_MaxFileSize').returns(100);
			models.Messages.findOneById.resolves(null);
			models.Messages.findOneBySlackBotIdAndSlackTs.resolves(null);
			models.Users.findOneById.resolves({ _id: 'rocket.cat', username: 'rocket.cat' });
			fileStore.insert.callsFake(async ({ name }) => ({ _id: `upload-${name}`, name }));
			parseFileIntoMessageAttachments.callsFake(async (upload) => ({
				files: [{ _id: upload._id, name: upload.name }],
				attachments: [{ title: upload.name }],
			}));

			rocket = {
				getChannel: sinon.stub().resolves(rocketChannel),
				getUser: sinon.stub().resolves(rocketUser),
				createRocketID: sinon.stub().callsFake((channel: string, ts: string) => `slack-${channel}-${ts.replace(/\./g, '-')}`),
				createAndSaveMessage: sinon.stub().resolves(),
				findUser: sinon.stub().resolves(rocketUser),
				convertSlackMsgTxtToRocketTxtFormat: sinon.stub().returnsArg(0),
			};
			downloadFile = sinon.stub().resolves({ content: Buffer.from('png-bytes'), contentType: 'image/png' });

			adapter = new SlackAdapter({});
			adapter.setRocket(rocket);
			adapter.slackAPI = { downloadFile };
		});

		const savedMessage = () => {
			const [, , slackMessage, msgDataDefaults] = rocket.createAndSaveMessage.firstCall.args;
			return { slackMessage, msgDataDefaults };
		};

		it('should store every file and keep the text as the caption', async () => {
			await adapter.processFileShare(createSlackMessage([createSlackFile('F1'), createSlackFile('F2')], 'look at these'));

			expect(downloadFile.args.map(([url]) => url)).to.deep.equal([
				'https://files.slack.com/files-pri/T1-F1/download/F1.png',
				'https://files.slack.com/files-pri/T1-F2/download/F2.png',
			]);
			expect(fileStore.insert.firstCall.args[0]).to.deep.equal({
				name: 'F1.png',
				size: 9,
				type: 'image/png',
				typeGroup: 'image',
				rid: 'room1',
				userId: 'user1',
			});
			expect(parseFileIntoMessageAttachments.firstCall.args.slice(1)).to.deep.equal(['room1', rocketUser]);

			const { slackMessage, msgDataDefaults } = savedMessage();
			expect(slackMessage.text).to.equal('look at these');
			expect(slackMessage.subtype).to.be.undefined;
			expect(msgDataDefaults).to.deep.include({
				_id: 'slack-C1-1700000000-000100',
				updatedBySlack: true,
				groupable: false,
				file: { _id: 'upload-F1.png', name: 'F1.png' },
				files: [
					{ _id: 'upload-F1.png', name: 'F1.png' },
					{ _id: 'upload-F2.png', name: 'F2.png' },
				],
				attachments: [{ title: 'F1.png' }, { title: 'F2.png' }],
			});
		});

		it('should link a file that could not be downloaded and still attach the others', async () => {
			downloadFile.onFirstCall().rejects(new Error('Unexpected response status 404'));

			await adapter.processFileShare(createSlackMessage([createSlackFile('F1'), createSlackFile('F2')], 'caption'));

			const { slackMessage, msgDataDefaults } = savedMessage();
			expect(slackMessage.text).to.equal('caption\nhttps://team.slack.com/files/U1/F1/F1.png');
			expect(msgDataDefaults.files).to.deep.equal([{ _id: 'upload-F2.png', name: 'F2.png' }]);
			expect(slackLogger.error.calledOnce).to.be.true;
		});

		it('should not repeat a link the caption already contains', async () => {
			downloadFile.rejects(new Error('Unexpected response status 404'));

			await adapter.processFileShare(createSlackMessage([createSlackFile('F1')], 'see <https://team.slack.com/files/U1/F1/F1.png>'));

			const { slackMessage, msgDataDefaults } = savedMessage();
			expect(slackMessage.text).to.equal('see <https://team.slack.com/files/U1/F1/F1.png>');
			expect(msgDataDefaults).to.not.have.property('files');
		});

		it('should link a file Slack offers no download for', async () => {
			await adapter.processFileShare(
				createSlackMessage([createSlackFile('F1', { url_private_download: undefined, mode: 'hidden_by_limit' })]),
			);

			expect(downloadFile.called).to.be.false;
			expect(savedMessage().slackMessage.text).to.equal('https://team.slack.com/files/U1/F1/F1.png');
		});

		it('should not download a file larger than the upload size limit', async () => {
			await adapter.processFileShare(createSlackMessage([createSlackFile('F1', { size: 101 })]));

			expect(downloadFile.called).to.be.false;
			expect(fileStore.insert.called).to.be.false;
			expect(savedMessage().slackMessage.text).to.equal('https://team.slack.com/files/U1/F1/F1.png');
		});

		it('should cap the download at the upload size limit', async () => {
			await adapter.processFileShare(createSlackMessage([createSlackFile('F1')]));

			expect(downloadFile.firstCall.args[1]).to.equal(100);
		});

		// Slack answers with its sign-in page when the app lacks the files:read scope
		it('should not store a web page returned for a file that is not one', async () => {
			downloadFile.resolves({ content: Buffer.from('<html></html>'), contentType: 'text/html; charset=utf-8' });

			await adapter.processFileShare(createSlackMessage([createSlackFile('F1')]));

			expect(fileStore.insert.called).to.be.false;
			expect(savedMessage().slackMessage.text).to.equal('https://team.slack.com/files/U1/F1/F1.png');
		});

		it('should store an HTML file shared on Slack', async () => {
			downloadFile.resolves({ content: Buffer.from('<html></html>'), contentType: 'text/html' });

			await adapter.processFileShare(createSlackMessage([createSlackFile('F1', { name: 'page.html', mimetype: 'text/html', size: 13 })]));

			expect(fileStore.insert.calledOnce).to.be.true;
		});

		it('should not store a web page returned in place of an HTML file', async () => {
			downloadFile.resolves({ content: Buffer.from('<html>sign in</html>'), contentType: 'text/html' });

			await adapter.processFileShare(createSlackMessage([createSlackFile('F1', { mimetype: 'text/html', size: 13 })]));

			expect(fileStore.insert.called).to.be.false;
			expect(savedMessage().slackMessage.text).to.equal('https://team.slack.com/files/U1/F1/F1.png');
		});

		it('should not save a blank message for a file Slack gives no details of', async () => {
			await adapter.processFileShare(createSlackMessage([{ id: 'F1', mode: 'tombstone' }]));

			expect(rocket.createAndSaveMessage.called).to.be.false;
		});

		it('should import the files once when two apps receive the same message', async () => {
			const otherAdapter: any = new SlackAdapter({});
			otherAdapter.setRocket(rocket);
			otherAdapter.slackAPI = { downloadFile };

			await Promise.all([
				adapter.processFileShare(createSlackMessage([createSlackFile('F1')])),
				otherAdapter.processFileShare(createSlackMessage([createSlackFile('F1')])),
			]);

			expect(fileStore.insert.calledOnce).to.be.true;
			expect(rocket.createAndSaveMessage.calledOnce).to.be.true;
		});

		describe('when the message changes on Slack', () => {
			const permalink = 'https://team.slack.com/files/U1/F1/F1.png';
			const previous_message = { user: 'U1', ts: '1700000000.000100' };

			// Holds the download until `finishDownload` is called, and lets the message be found once it is saved
			const startImport = async () => {
				let finishDownload!: () => void;
				downloadFile.returns(
					new Promise((resolve) => {
						finishDownload = () => resolve({ content: Buffer.from('png-bytes'), contentType: 'image/png' });
					}),
				);
				rocket.createAndSaveMessage.callsFake(async () => {
					models.Messages.findOneById.resolves({ _id: 'slack-C1-1700000000-000100', msg: 'caption' });
				});
				const importing = adapter.processFileShare(createSlackMessage([createSlackFile('F1')], 'caption'));
				await new Promise((resolve) => setImmediate(resolve));

				return { importing, finishDownload };
			};

			it('should delete a message that was deleted while its files were downloading', async () => {
				const { importing, finishDownload } = await startImport();
				const deleting = adapter.processMessageDeleted({ channel: 'C1', previous_message });
				await new Promise((resolve) => setImmediate(resolve));

				finishDownload();
				await Promise.all([importing, deleting]);

				expect(deleteMessage.calledOnce).to.be.true;
				expect(deleteMessage.firstCall.args[0]).to.deep.include({ _id: 'slack-C1-1700000000-000100' });
			});

			it('should apply an edit made while the files were downloading', async () => {
				const { importing, finishDownload } = await startImport();
				const editing = adapter.processMessageChanged({
					channel: 'C1',
					previous_message,
					message: { ts: '1700000000.000100', text: 'new caption', files: [createSlackFile('F1')] },
				});
				await new Promise((resolve) => setImmediate(resolve));

				finishDownload();
				await Promise.all([importing, editing]);

				expect(updateMessage.calledOnce).to.be.true;
				expect(updateMessage.firstCall.args[0]).to.deep.include({ msg: 'new caption' });
			});

			it('should keep the link of a file that could not be imported', async () => {
				models.Messages.findOneById.resolves({ _id: 'slack-C1-1700000000-000100', msg: `caption\n${permalink}` });
				const message = { ts: '1700000000.000100', files: [createSlackFile('F1'), createSlackFile('F2')] };

				await adapter.processMessageChanged({ channel: 'C1', previous_message, message: { ...message, text: 'caption' } });
				expect(updateMessage.called).to.be.false;

				await adapter.processMessageChanged({ channel: 'C1', previous_message, message: { ...message, text: 'new caption' } });
				expect(updateMessage.firstCall.args[0]).to.deep.include({ msg: `new caption\n${permalink}` });
			});
		});

		it('should not save the message when file uploads from Slack are disabled', async () => {
			settingsGet.withArgs('SlackBridge_FileUpload_Enabled').returns(false);

			await adapter.processFileShare(createSlackMessage([createSlackFile('F1')]));

			expect(downloadFile.called).to.be.false;
			expect(rocket.createAndSaveMessage.called).to.be.false;
		});

		it('should not import the files again for a message already saved', async () => {
			models.Messages.findOneById.resolves({ _id: 'slack-C1-1700000000-000100' });

			await adapter.processFileShare(createSlackMessage([createSlackFile('F1')]));

			expect(downloadFile.called).to.be.false;
			expect(rocket.createAndSaveMessage.called).to.be.false;
		});
	});
});
