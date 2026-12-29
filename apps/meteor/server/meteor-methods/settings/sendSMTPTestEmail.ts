import { ClientSafeError } from '@rocket.chat/core-services';
import type { ServerMethods } from '@rocket.chat/ddp-client';
import { Users } from '@rocket.chat/models';

import { methodDeprecationLogger } from '../../lib/deprecationWarningLogger';
import { registerMethods } from '../../lib/methods/invokeMethod';
import * as Mailer from '../../lib/notifications/email/api';
import { limitMethodPerUser } from '../../lib/rateLimiting/ddpRateLimiter';
import { settings } from '../../settings';

declare module '@rocket.chat/ddp-client' {
	interface ServerMethods {
		sendSMTPTestEmail(): {
			message: string;
			params: string[];
		};
	}
}

registerMethods<ServerMethods>({
	async sendSMTPTestEmail() {
		methodDeprecationLogger.method('sendSMTPTestEmail', '10.0.0', '/v1/smtp.test');
		if (!this.userId) {
			throw new ClientSafeError('error-unauthenticated', 'Unauthenticated', {
				method: 'sendSMTPTestEmail',
			});
		}
		const user = await Users.findOneById(this.userId);
		if (!user?.emails?.[0]?.address) {
			throw new ClientSafeError('error-invalid-email', 'Invalid email', {
				method: 'sendSMTPTestEmail',
			});
		}
		try {
			await Mailer.send({
				to: user.emails[0].address,
				from: settings.get('From_Email'),
				subject: 'SMTP Test Email',
				html: '<p>You have successfully sent an email</p>',
			});
		} catch ({ message }: any) {
			throw new ClientSafeError('error-email-send-failed', `Error trying to send email: ${message}`, {
				method: 'sendSMTPTestEmail',
				message,
			});
		}
		return {
			message: 'Sending_your_mail_to_s',
			params: [user.emails[0].address],
		};
	},
});

limitMethodPerUser('sendSMTPTestEmail', 1, 1000);
