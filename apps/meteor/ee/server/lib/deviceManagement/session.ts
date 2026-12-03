import { ClientSafeError } from '@rocket.chat/core-services';
import type { ISocketConnection } from '@rocket.chat/core-typings';
import { Users } from '@rocket.chat/models';
import moment from 'moment';
import { UAParser } from 'ua-parser-js';

import { t } from '../../../../lib/i18n';
import { getAccountEmailSender } from '../../../../server/lib/auth/accountEmails';
import * as Mailer from '../../../../server/lib/notifications/email/api';
import { UAParserDesktop, UAParserMobile } from '../../../../server/lib/statistics/lib/UAParserCustom';
import { getUserPreference } from '../../../../server/lib/utils/lib/getUserPreference';
import { deviceManagementEvents } from '../../../../server/services/device-management/events';
import { settings } from '../../../../server/settings';

let mailTemplates: string;

Mailer.getTemplate('Device_Management_Email_Body', (template) => {
	mailTemplates = template;
});

const uaParser = async (
	uaString: ISocketConnection['httpHeaders']['user-agent'],
): Promise<UAParser.IResult & { app?: { name: string; version: string; bundle: string } }> => {
	const ua = new UAParser(uaString);
	const result: UAParser.IResult & { app?: { name: string; version: string; bundle: string } } = {
		...ua.getResult(),
		...(uaString && UAParserMobile.isMobileApp(uaString) && UAParserMobile.uaObject(uaString)),
		...(uaString && UAParserDesktop.isDesktopApp(uaString) && UAParserDesktop.uaObject(uaString)),
	};
	return result;
};

export const listenSessionLogin = () => {
	return deviceManagementEvents.on('device-login', async ({ userId, userAgent, clientAddress }) => {
		const deviceEnabled = settings.get('Device_Management_Enable_Login_Emails');

		if (!deviceEnabled) {
			return;
		}

		const user = await Users.findOneByIdWithEmailAddress(userId, {
			projection: { 'name': 1, 'username': 1, 'emails': 1, 'settings.preferences.receiveLoginDetectionEmail': 1 },
		});

		if (!user?.emails?.length) {
			return;
		}

		const userReceiveLoginEmailPreference =
			!settings.get('Device_Management_Allow_Login_Email_preference') ||
			(await getUserPreference(userId, 'receiveLoginDetectionEmail', true));

		if (!userReceiveLoginEmailPreference) {
			return;
		}

		const dateFormat = settings.get<string>('Message_TimeAndDateFormat');

		const {
			name,
			username,
			emails: [{ address: email }],
		} = user;

		const { browser, os, device, cpu, app } = await uaParser(userAgent);

		const mailData = {
			name,
			username,
			browserInfo: `${browser.name || 'Unknown Client'} ${browser.version || ''}`.trim(),
			osInfo: `${os.name || 'Unknown OS'}`,
			deviceInfo: `${device.type || t('Device_Management_Device_Unknown')} ${device.vendor || ''} ${device.model || ''} ${
				cpu.architecture || ''
			}`,
			ipInfo: clientAddress,
			userAgent: '',
			date: moment().format(dateFormat),
		};

		switch (device.type) {
			case 'mobile':
			case 'tablet':
			case 'smarttv':
				mailData.browserInfo = `${browser.name} ${browser.version}`;
				mailData.osInfo = `${os.name}`;
				mailData.deviceInfo = `${device.type} ${device.vendor || ''} ${device.model || ''} ${cpu.architecture || ''}`;
				break;
			case 'mobile-app':
				mailData.browserInfo = `Rocket.Chat App ${app?.bundle || app?.version}`;
				mailData.osInfo = `${os.name}`;
				mailData.deviceInfo = 'Mobile App';
				break;
			case 'desktop-app':
				mailData.browserInfo = `Rocket.Chat ${app?.name || browser.name} ${app?.bundle || app?.version || browser.version}`;
				mailData.osInfo = `${os.name}`;
				mailData.deviceInfo = `Desktop App ${cpu.architecture || ''}`;
				break;
			default:
				mailData.userAgent = userAgent || '';
				break;
		}

		try {
			await Mailer.send({
				to: `${name} <${email}>`,
				from: getAccountEmailSender(),
				subject: settings.get('Device_Management_Email_Subject'),
				html: mailTemplates,
				data: mailData,
			});
		} catch ({ message }: any) {
			throw new ClientSafeError('error-email-send-failed', `Error trying to send email: ${message}`, {
				method: 'listenSessionLogin',
				message,
			});
		}
	});
};
