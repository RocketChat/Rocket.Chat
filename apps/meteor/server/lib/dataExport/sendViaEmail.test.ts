import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { after, afterEach, before, describe, it, mock } from 'node:test';

import type { IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import moment from 'moment';
import sinon from 'sinon';

const send = sinon.stub();

let sendViaEmail: typeof import('./sendViaEmail').sendViaEmail;

describe.only('Export - sendViaEmail', () => {
	before(async () => {
		mock.module('../../settings', { exports: { settings: { get: () => 'from@example.com' } } });
		mock.module('../privateAssets', {
			exports: {
				readPrivateAssetText: (relativePath: string) => readFile(path.join(__dirname, '../../../private', relativePath), 'utf8'),
			},
		});
		mock.module('../messaging/Message', { exports: { Message: { parse: () => 'message' } } });
		mock.module('../notifications/email/api', { exports: { checkAddressFormat: () => true, send } });
		mockModel('Users', { findUsersByUsernames: sinon.stub().returns({ toArray: async () => [] }) });
		mockModel('Messages', {
			findByRoomIdAndMessageIds: sinon.stub().returns({
				toArray: async () => [{ _id: 'message-id', ts: new Date(2001, 8, 8, 22, 46), u: { username: 'john.doe' } }],
			}),
		});
		({ sendViaEmail } = await import('./sendViaEmail'));
	});

	after(() => mock.restoreAll());

	afterEach(() => {
		moment.locale('en');
		send.reset();
	});

	const exportIn = async (language: string): Promise<string> => {
		await sendViaEmail(
			{ rid: 'room-id', toUsers: [], toEmails: ['to@example.com'], subject: 'subject', messages: ['message-id'], language },
			{ _id: 'user-id', language } as IUser,
		);
		return send.firstCall.args[0].html;
	};

	for (const language of ['es', 'zh']) {
		it(`should not change the global moment locale when exporting in "${language}"`, async () => {
			await exportIn(language);

			expect(moment.locale()).to.equal('en');
			expect(moment.utc('2001-09-10').format('dddd')).to.equal('Monday');
		});
	}

	it('should format the message dates in the language of the export', async () => {
		expect(await exportIn('es')).to.include('08/09/2001 22:46');
	});

	it('should format the message dates when moment names the language differently', async () => {
		expect(await exportIn('zh')).to.include('2001/09/08 22:46');
	});

	it('should format the message dates in English when exporting in English', async () => {
		expect(await exportIn('en')).to.include('09/08/2001 10:46 PM');
	});
});
