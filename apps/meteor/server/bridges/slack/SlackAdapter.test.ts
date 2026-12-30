import { once } from 'node:events';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Readable } from 'node:stream';
import { text } from 'node:stream/consumers';
import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

let SlackAdapter: any;
let server: http.Server;
let received: http.IncomingMessage | undefined;
let stored: string | undefined;
const sendMessage = sinon.stub();

describe('SlackAdapter.uploadFileFromSlack', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { Message: {}, ClientSafeError: Error } });
		mock.module('@slack/bolt', { exports: { App: class {} } });
		mock.module('@slack/rtm-api', { exports: { RTMClient: class {} } });
		mock.module('./logger', { exports: { slackLogger: { debug: sinon.stub(), error: sinon.stub(), info: sinon.stub() } } });
		mock.module('./SlackAPI', { exports: { SlackAPI: class {} } });
		mock.module('../../lib/media/file-upload', {
			exports: {
				FileUpload: {
					getStore: () => ({
						insert: async (details: object, stream: Readable) => {
							stored = await text(stream);
							return { ...details, _id: 'file-id' };
						},
					}),
					getPath: (path: string) => `/file-upload/${path}`,
				},
			},
		});
		mock.module('../../lib/messages/deleteMessage', { exports: { deleteMessage: sinon.stub() } });
		mock.module('../../lib/messages/sendMessage', { exports: { sendMessage } });
		mock.module('../../lib/messages/updateMessage', { exports: { updateMessage: sinon.stub() } });
		mock.module('../../lib/messaging/reactions/setReaction', { exports: { executeSetReaction: sinon.stub() } });
		mock.module('../../lib/rooms/addUserToRoom', { exports: { addUserToRoom: sinon.stub() } });
		mock.module('../../lib/rooms/archiveRoom', { exports: { archiveRoom: sinon.stub() } });
		mock.module('../../lib/rooms/removeUserFromRoom', { exports: { removeUserFromRoom: sinon.stub() } });
		mock.module('../../lib/rooms/settings', { exports: { saveRoomName: sinon.stub(), saveRoomTopic: sinon.stub() } });
		mock.module('../../lib/rooms/unarchiveRoom', { exports: { unarchiveRoom: sinon.stub() } });
		mock.module('../../lib/utils/getURL', { exports: { getWorkspaceURL: sinon.stub() } });
		mock.module('../../lib/utils/getUserAvatarURL', { exports: { getUserAvatarURL: sinon.stub() } });
		mock.module('../../settings', { exports: { settings: { get: sinon.stub() } } });
		SlackAdapter = (await import('./SlackAdapter')).default;

		server = http.createServer((req, res) => {
			received = req;
			res.end('file content');
		});
		server.listen(0, '127.0.0.1');
		await once(server, 'listening');
	});

	after(() => {
		mock.restoreAll();
		server.close();
	});

	it('should download the file with the Slack token and post it in the room', async () => {
		const adapter = new SlackAdapter({});
		adapter.apiToken = 'xoxb-token';
		const posted = new Promise<any>((resolve) => {
			sendMessage.callsFake((_user, message) => resolve(message));
		});
		const { port } = server.address() as AddressInfo;

		await adapter.uploadFileFromSlack(
			{ rid: 'rid', name: 'a b.png', type: 'image/png', size: 12 },
			`http://127.0.0.1:${port}/files-pri/T1-F1/download/a%20b.png?t=1&x=y`,
			{ _id: 'uid' },
			{ _id: 'rid' },
			new Date(0),
			false,
		);
		const message = await posted;

		expect(received?.url).to.equal('/files-pri/T1-F1/download/a%20b.png?t=1&x=y');
		expect(received?.headers).to.include({ authorization: 'Bearer xoxb-token', host: `127.0.0.1:${port}` });
		expect(stored).to.equal('file content');
		expect(message).to.deep.include({ rid: 'rid', file: { _id: 'file-id' } });
		expect(message.attachments[0]).to.include({ title: 'a b.png', image_url: '/file-upload/file-id/a%20b.png' });
	});
});
