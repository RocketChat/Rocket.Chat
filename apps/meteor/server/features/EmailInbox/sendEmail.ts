import type { IUser } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';
import type Mail from 'nodemailer/lib/mailer';

import { sendMessage } from '../../lib/messages/sendMessage';
import type { Inbox } from './EmailInbox';
import { logger } from './logger';

export const getRocketCatUser = async (): Promise<IUser | null> => Users.findOneById('rocket.cat');

// TODO: change these messages with room notifications
export const sendErrorReplyMessage = async (error: string, options: any): Promise<unknown> => {
	if (!options?.rid || !options?.msgId) {
		return;
	}

	const message = {
		groupable: false,
		msg: `@${options.sender} something went wrong when replying email, sorry. **Error:**: ${error}`,
		_id: String(Date.now()),
		rid: options.rid,
		ts: new Date(),
	};

	const user = await getRocketCatUser();
	if (!user) {
		return;
	}

	return sendMessage(user, message, { _id: options.rid });
};

export async function sendEmail(inbox: Inbox, mail: Mail.Options, options?: any): Promise<{ messageId: string } | undefined> {
	return inbox.smtp
		.sendMail({
			from: inbox.config.senderInfo
				? {
						name: inbox.config.senderInfo,
						address: inbox.config.email,
					}
				: inbox.config.email,
			...mail,
		})
		.then((info) => {
			logger.info({ msg: 'Message sent', info });
			return info;
		})
		.catch(async (err) => {
			logger.error({ msg: 'Error sending Email reply', err });

			if (!options?.msgId) {
				return undefined;
			}

			await sendErrorReplyMessage(err.message, options);
			return undefined;
		});
}
