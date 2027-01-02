// Expects the following details:
// {
// 	body: '<table>',
// 	subject: 'Rocket.Chat, 17 Users, 24 Messages, 1 File, 799504 Minutes, in #random',
//  files: ['i3nc9l3mn']
// }
import { Uploads } from '@rocket.chat/models';
import type { SendMailOptions } from 'nodemailer';

import * as Mailer from '../../../lib/notifications/email/api';
import { settings } from '../../../settings';
import { UploadFS } from '../../../ufs';

export const sendEmail = async (data: { files: string[]; subject: string; body: string }) => {
	const attachments: NonNullable<SendMailOptions['attachments']> = [];

	for (const fileId of data.files) {
		const file = await Uploads.findOneById(fileId);
		// `file.store` holds a store name such as `GridFS:Uploads` or `FileSystem:Uploads`; the collection name
		// and the `fileSystem` alias the old check compared against never appear here, so no file was ever read.
		if (!file?.store) {
			continue;
		}

		const store = UploadFS.getStore(file.store);

		if (!store) {
			continue;
		}

		attachments.push({
			filename: file.name,
			content: await store.getReadStream(fileId, file),
		});
	}

	await Mailer.sendNoWrap({
		to: settings.get('Smarsh_Email'),
		from: settings.get('From_Email'),
		subject: data.subject,
		html: data.body,
		attachments,
	});
};
