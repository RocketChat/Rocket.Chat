import { after, before, describe, it, mock } from 'node:test';
import { fileURLToPath } from 'node:url';

import { faker } from '@faker-js/faker';
import { mockModel } from '@rocket.chat/models/testing';
import { unescapeHTML } from '@rocket.chat/tools';
import { expect } from 'chai';
import sinon from 'sinon';

import { exportMessagesMock } from '../../../tests/mocks/server/modules/apps/messages.data';
import { joinPath } from '../fileUtils';
import type { MessageData } from './exportRoomMessagesToFile';

// Create stubs for dependencies
const stubs = {
	findPaginatedMessages: sinon.stub(),
	mkdir: sinon.stub(),
	writeFile: sinon.stub(),
	findPaginatedMessagesCursor: sinon.stub(),
	findPaginatedMessagesTotal: sinon.stub(),
	translateKey: sinon.stub(),
	settings: sinon.stub(),
};

let getMessageData: any;
let exportRoomMessages: any;
let exportMessageObject: any;

describe('exportRoomMessagesToFile', () => {
	before(async () => {
		mock.module('fs/promises', {
			exports: {
				mkdir: stubs.mkdir,
				writeFile: stubs.writeFile,
			},
		});
		mock.module('../i18n', {
			exports: {
				i18n: {
					t: stubs.translateKey,
				},
			},
		});
		mock.module('../../settings', {
			exports: {
				settings: stubs.settings,
			},
		});
		({ getMessageData, exportRoomMessages, exportMessageObject } = await import('./exportRoomMessagesToFile'));
	});

	after(() => mock.restoreAll());

	describe('Export - exportMessageObject', () => {
		let messagesData: MessageData[];
		const translationPlaceholder = 'translation-placeholder';
		before(() => {
			stubs.translateKey.returns(translationPlaceholder);
			messagesData = exportMessagesMock.map((message) => getMessageData(message, false));
		});

		it('should only stringify message object when exporting message as json', async () => {
			const result = await exportMessageObject('json', messagesData[3]);

			expect(result).to.be.a.string;
			expect(result).to.equal(JSON.stringify(messagesData[3]));
		});

		it('should correctly add tags when exporting plain text message object as html', async () => {
			const result = await exportMessageObject('html', messagesData[3]);

			expect(result).to.be.a.string;
			expect(result).to.equal(
				`<p><strong>${messagesData[3].username}</strong> (${new Date(messagesData[3].ts).toUTCString()}):<br/>\n${messagesData[3].msg}\n</p>`,
			);
		});

		it('should correctly format system messages when exporting message object as html', async () => {
			const result = await exportMessageObject('html', messagesData[0]);

			expect(messagesData[0].msg).to.equal(translationPlaceholder);
			expect(result).to.be.a.string;
			expect(result).to.equal(
				`<p><strong>${messagesData[0].username}</strong> (${new Date(messagesData[0].ts).toUTCString()}):<br/>\n<i>${
					messagesData[0].msg
				}</i>\n</p>`,
			);
		});

		it('should correctly format non italic system messages when exporting message object as html', async () => {
			const result = await exportMessageObject('html', messagesData[4]);

			expect(messagesData[4].msg).to.equal(translationPlaceholder);
			expect(result).to.be.a.string;
			expect(result).to.equal(
				`<p><strong>${messagesData[4].username}</strong> (${new Date(messagesData[4].ts).toUTCString()}):<br/>\n${messagesData[4].msg}\n</p>`,
			);
		});

		it('should correctly reference file when exporting a message object with an attachment as html', async () => {
			const result = await exportMessageObject('html', messagesData[1], [exportMessagesMock[1].file]);

			expect(result).to.be.a.string;
			expect(result).to.equal(
				`<p><strong>${messagesData[1].username}</strong> (${new Date(messagesData[1].ts).toUTCString()}):<br/>\n${
					messagesData[1].msg
				}\n<br/><a href="./assets/${exportMessagesMock[1].file?._id}-${exportMessagesMock[1].file?.name}">${
					messagesData[1].attachments?.[0].title
				}</a>\n</p>`,
			);
		});

		it('should use fallback attachment description when no title is provided on message object export as html', async () => {
			const result = await exportMessageObject('html', messagesData[2], [exportMessagesMock[2].file]);

			expect(stubs.translateKey.calledWith('Message_Attachments')).to.be.true;
			expect(result).to.be.a.string;
			expect(result).to.equal(
				`<p><strong>${messagesData[2].username}</strong> (${new Date(messagesData[2].ts).toUTCString()}):<br/>\n${
					exportMessagesMock[1].msg
				}\n<br/><a href="./assets/${exportMessagesMock[2].file?._id}-${
					exportMessagesMock[2].file?.name
				}">${translationPlaceholder}</a>\n</p>`,
			);
		});
	});

	describe('Export - exportMessageObject HTML escaping (XSS prevention)', () => {
		const ts = new Date('2020-01-01T00:00:00.000Z');

		it('should escape HTML in the message body when exporting as html', async () => {
			const result = await exportMessageObject('html', {
				msg: '<img src=x onerror="alert(1)">',
				username: 'attacker',
				ts,
			});

			expect(result).to.contain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
			expect(result).to.not.contain('<img src=x');
		});

		it('should escape HTML in the username when exporting as html', async () => {
			const result = await exportMessageObject('html', {
				msg: 'hello',
				username: '<script>alert(1)</script>',
				ts,
			});

			expect(result).to.contain('&lt;script&gt;alert(1)&lt;/script&gt;');
			expect(result).to.not.contain('<script>');
		});

		it('should escape HTML inside italicized (system) messages when exporting as html', async () => {
			const result = await exportMessageObject('html', {
				msg: '<img src=x onerror=alert(1)>',
				username: 'attacker',
				ts,
				type: 'wm',
			});

			expect(result).to.contain('<i>&lt;img src=x onerror=alert(1)&gt;</i>');
			expect(result).to.not.contain('<img src=x');
		});

		it('should escape HTML in the attachment description and prevent href attribute breakout', async () => {
			const result = await exportMessageObject(
				'html',
				{
					msg: 'file',
					username: 'attacker',
					ts,
					attachments: [
						{
							type: 'file',
							title: '<img src=x onerror=alert(1)>',
							title_link: '/file-upload/evil-id/x',
						},
					] as any,
				},
				[{ _id: 'evil-id', name: '"><img src=x onerror=alert(1)>.png' } as any],
			);

			expect(result).to.contain('&lt;img src=x');
			expect(result).to.not.contain('<img src=x');
			// the crafted filename must not break out of the href="" attribute
			expect(result).to.not.contain('"><img');
		});

		[
			'Invoice #12.pdf',
			'report?.pdf',
			'100%25 done.txt',
			"it's & more.txt",
			`${'long name '.repeat(12)}.pdf`,
			`${'a'.repeat(94)}\u{1F600}.png`,
		].forEach((name) => {
			it(`should link to the file saved in the assets folder when it is named ${name}`, () => {
				const html = exportMessageObject('html', { msg: 'file', username: 'user', ts }, [{ _id: 'file', name } as any]);
				const href = unescapeHTML(html.match(/href="([^"]*)"/)?.[1] ?? '');

				expect(fileURLToPath(new URL(href, 'file:///export/room.html'))).to.equal(
					joinPath('/export/assets', `file-${name}`).toWellFormed(),
				);
			});
		});

		it('should not escape plain JSON exports (escaping is html-only)', async () => {
			const messageObject = { msg: '<b>x</b>', username: 'attacker', ts };
			const result = await exportMessageObject('json', messageObject);

			expect(result).to.equal(JSON.stringify(messageObject));
		});
	});

	describe('Export - exportRoomMessages', () => {
		const totalMessages = 10;
		const userData = {
			_id: faker.database.mongodbObjectId(),
			name: faker.person.fullName(),
			username: faker.internet.username(),
		};

		before(() => {
			mockModel('Messages', { findPaginated: stubs.findPaginatedMessages });
			stubs.findPaginatedMessagesCursor.resolves(exportMessagesMock);
			stubs.findPaginatedMessagesTotal.resolves(totalMessages);
			stubs.findPaginatedMessages.returns({
				cursor: { toArray: stubs.findPaginatedMessagesCursor },
				totalCount: stubs.findPaginatedMessagesTotal(),
			});
			stubs.translateKey.returns('translated-placeholder-uj');
		});

		it('should correctly export multiple messages to result when exporting room as json', async () => {
			const result = await exportRoomMessages('test-rid', 'json', 0, 100, userData);

			expect(stubs.translateKey.calledWith('User_joined_the_channel')).to.be.true;
			expect(result).to.be.an('object');
			expect(result).to.have.property('total', totalMessages);
			expect(result).to.have.property('exported', exportMessagesMock.length);
			expect(result).to.have.property('messages').that.is.an('array').of.length(exportMessagesMock.length);
			const messagesWithFiles = exportMessagesMock.filter((message) => message.file);
			expect(result).to.have.property('uploads').that.is.an('array').of.length(messagesWithFiles.length);
		});

		it('should correctly export multiple messages to result when exporting room as html', async () => {
			const result = await exportRoomMessages('test-rid', 'html', 0, 100, userData);

			expect(stubs.translateKey.calledWith('User_joined_the_channel')).to.be.true;
			expect(result).to.be.an('object');
			expect(result).to.have.property('total', totalMessages);
			expect(result).to.have.property('exported', exportMessagesMock.length);
			expect(result).to.have.property('messages').that.is.an('array').of.length(exportMessagesMock.length);
			const messagesWithFiles = exportMessagesMock.filter((message) => message.file);
			expect(result).to.have.property('uploads').that.is.an('array').of.length(messagesWithFiles.length);
		});

		it('should export multiple files and filter out thumbnails', async () => {
			const message = {
				_id: faker.database.mongodbObjectId(),
				rid: 'test-rid',
				ts: new Date(),
				u: { _id: faker.database.mongodbObjectId(), username: 'testuser' },
				msg: 'Message with files',
				files: [
					{ _id: 'file-1', name: 'photo.jpg', type: 'image/jpeg', size: 500000 },
					{ _id: 'file-2', name: 'doc.pdf', type: 'application/pdf', size: 10000 },
					{ _id: 'thumb-1', name: 'photo_thumb.jpg', type: 'image/jpeg', size: 5000, typeGroup: 'thumb' },
				],
				attachments: [{ type: 'file', title: 'photo.jpg', title_link: '/file-upload/file-1/photo.jpg' }],
			};

			stubs.findPaginatedMessagesCursor.resolves([message]);
			stubs.findPaginatedMessagesTotal.resolves(1);
			stubs.findPaginatedMessages.returns({
				cursor: { toArray: stubs.findPaginatedMessagesCursor },
				totalCount: stubs.findPaginatedMessagesTotal(),
			});

			const result = await exportRoomMessages('test-rid', 'html', 0, 100, userData);

			expect(result.uploads).to.have.length(2);
			expect(result.uploads.some((f: { typeGroup?: string }) => f.typeGroup === 'thumb')).to.be.false;
		});

		it('should fallback to msg.file when msg.files is not available', async () => {
			const message = {
				_id: faker.database.mongodbObjectId(),
				rid: 'test-rid',
				ts: new Date(),
				u: { _id: faker.database.mongodbObjectId(), username: 'testuser' },
				msg: 'Old format message',
				file: { _id: 'single-file', name: 'doc.pdf', type: 'application/pdf', size: 10000 },
				attachments: [{ type: 'file', title: 'doc.pdf', title_link: '/file-upload/single-file/doc.pdf' }],
			};

			stubs.findPaginatedMessagesCursor.resolves([message]);
			stubs.findPaginatedMessagesTotal.resolves(1);
			stubs.findPaginatedMessages.returns({
				cursor: { toArray: stubs.findPaginatedMessagesCursor },
				totalCount: stubs.findPaginatedMessagesTotal(),
			});

			const result = await exportRoomMessages('test-rid', 'html', 0, 100, userData);

			expect(result.uploads).to.have.length(1);
			expect(result.uploads[0]._id).to.equal('single-file');
		});
	});
});
