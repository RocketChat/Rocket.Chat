import { AppEvents, Apps } from '@rocket.chat/apps';
import { ClientSafeError } from '@rocket.chat/core-services';
import type { ISetting } from '@rocket.chat/core-typings';
import { Settings } from '@rocket.chat/models';
import { escapeHTML, validateEmail } from '@rocket.chat/tools';
import juice from 'juice';
import type { SendMailOptions } from 'nodemailer';
import { stripHtml } from 'string-strip-html';
import _ from 'underscore';

import { strLeft, strRightBack } from '../../../../lib/utils/stringUtils';
import { settings } from '../../../settings';
import { i18n } from '../../i18n';
import { notifyOnSettingChanged } from '../../notifyListener';
import { replaceVariables } from './replaceVariables';
import { sendMail } from './transport';

let contentHeader: string | undefined;
let contentFooter: string | undefined;
let body: string | undefined;

// define server language for email translations
// @TODO: change TAPi18n.__ function to use the server language by default
let lng = 'en';
settings.watch<string>('Language', (value) => {
	lng = value || 'en';
});

export const replacekey = (str: string, key: string, value = ''): string =>
	str.replace(new RegExp(`(\\[${key}\\]|__${key}__)`, 'igm'), value);

export const translate = (str: string): string => replaceVariables(str, (_match, key) => i18n.t(key, { lng }));

export const replace = (str: string, data: { [key: string]: unknown } = {}): string => {
	if (!str) {
		return '';
	}

	const options = {
		Site_Name: settings.get<string>('Site_Name'),
		Site_URL: settings.get<string>('Site_Url'),
		Site_URL_Slash: settings.get<string>('Site_Url')?.replace(/\/?$/, '/'),
		...(typeof data.name === 'string' && data.name
			? {
					fname: strLeft(data.name, ' '),
					lname: strRightBack(data.name, ' '),
				}
			: {}),
		...data,
	};

	return Object.entries(options).reduce((ret, [key, value]) => replacekey(ret, key, value), translate(str));
};

const nonEscapeKeys = ['room_path'];

export const replaceEscaped = (str: string, data: { [key: string]: unknown } = {}): string => {
	const siteName = settings.get<string>('Site_Name');
	const siteUrl = settings.get<string>('Site_Url');

	return replace(str, {
		Site_Name: siteName ? escapeHTML(siteName) : undefined,
		Site_Url: siteUrl ? escapeHTML(siteUrl) : undefined,
		...Object.entries(data).reduce<{ [key: string]: string }>((ret, [key, value]) => {
			if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
				const text = String(value);
				ret[key] = nonEscapeKeys.includes(key) ? text : escapeHTML(text);
			}
			return ret;
		}, {}),
	});
};

export const wrap = (html: string, data: { [key: string]: unknown } = {}): string => {
	if (settings.get('email_plain_text_only')) {
		return replace(html, data);
	}

	if (!body) {
		throw new Error('error-email-body-not-initialized');
	}

	return replaceEscaped(body.replace('{{body}}', html), data);
};

export const inlinecss = (html: string): string => {
	const css = settings.get<string>('email_style');
	return css ? juice.inlineContent(html, css) : html;
};

export const getTemplate = (template: ISetting['_id'], fn: (html: string) => void, escape = true): void => {
	let html = '';

	settings.watch<string>(template, (value) => {
		html = value || '';
		fn(escape ? inlinecss(html) : html);
	});

	settings.watch<string>('email_style', () => {
		fn(escape ? inlinecss(html) : html);
	});
};

export const getTemplateWrapped = (template: ISetting['_id'], fn: (html: string) => void): void => {
	let html = '';
	const wrapInlineCSS = _.debounce(() => fn(wrap(inlinecss(html))), 100);

	settings.watch<string>('Email_Header', () => html && wrapInlineCSS());
	settings.watch<string>('Email_Footer', () => html && wrapInlineCSS());
	settings.watch<string>('email_style', () => html && wrapInlineCSS());
	settings.watch<string>(template, (value) => {
		html = value || '';
		return html && wrapInlineCSS();
	});
};

settings.watchMultiple(['Email_Header', 'Email_Footer'], () => {
	getTemplate(
		'Email_Header',
		(value) => {
			contentHeader = replace(value || '');
			body = inlinecss(`${contentHeader} {{body}} ${contentFooter}`);
		},
		false,
	);

	getTemplate(
		'Email_Footer',
		(value) => {
			contentFooter = replace(value || '');
			body = inlinecss(`${contentHeader} {{body}} ${contentFooter}`);
		},
		false,
	);

	body = inlinecss(`${contentHeader} {{body}} ${contentFooter}`);
});

const htmlToText = (html: string): string =>
	stripHtml(html, { dumpLinkHrefsNearby: { enabled: true, wrapHeads: '(', wrapTails: ')' } }).result;

export const checkAddressFormat = (adresses: string | string[]): boolean =>
	([] as string[]).concat(adresses).every((address) => validateEmail(address));

export const sendNoWrap = async ({
	to,
	from,
	replyTo,
	subject,
	html,
	text,
	headers,
	attachments,
}: {
	to: string | string[];
	from: string;
	replyTo?: string;
	subject: string;
	html?: string;
	text?: string;
	headers?: string;
	attachments?: SendMailOptions['attachments'];
}) => {
	if (!checkAddressFormat(to)) {
		throw new ClientSafeError('invalid email');
	}

	if (!text) {
		text = html ? htmlToText(html) : undefined;
	}

	if (settings.get('email_plain_text_only')) {
		html = undefined;
	}

	const value = await Settings.incrementValueById('Triggered_Emails_Count', 1, { returnDocument: 'after' });
	if (value) {
		void notifyOnSettingChanged(value);
	}

	const email = { to, from, replyTo, subject, html, text, headers };

	const eventResult = await Apps.self?.triggerEvent(AppEvents.IPreEmailSent, { email });

	// Read streams cannot cross the Apps IPC boundary, so the hook sees the email without the attachments
	// and they are put back on whatever the hook returns.
	const mail = attachments ? { ...(eventResult || email), attachments } : eventResult || email;

	setImmediate(() => sendMail(mail).catch((e) => console.error(e)));
};

export const send = async ({
	to,
	from,
	replyTo,
	subject,
	html,
	text,
	data,
	headers,
}: {
	to: string | string[];
	from: string;
	replyTo?: string;
	subject: string;
	html?: string;
	text?: string;
	headers?: string;
	data?: { [key: string]: unknown };
}): Promise<void> =>
	sendNoWrap({
		to,
		from,
		replyTo,
		subject: replace(subject, data),
		text: (text && replace(text, data)) || (html && htmlToText(replace(html, data))) || undefined,
		html: html ? wrap(html, data) : undefined,
		headers,
	});

// Needed because of https://github.com/microsoft/TypeScript/issues/36931
type Assert = (input: string, func: string) => asserts input;
export const checkAddressFormatAndThrow: Assert = (from: string, func: string): asserts from => {
	if (checkAddressFormat(from)) {
		return;
	}

	throw new ClientSafeError('error-invalid-from-address', 'Invalid from address', {
		function: func,
	});
};

export const getHeader = (): string | undefined => contentHeader;

export const getFooter = (): string | undefined => contentFooter;
