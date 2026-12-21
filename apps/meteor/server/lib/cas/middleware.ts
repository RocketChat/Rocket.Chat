import type { IncomingMessage, ServerResponse } from 'node:http';
import url from 'node:url';

import { validate } from '@rocket.chat/cas-validate';
import type { ICredentialToken, RequiredField } from '@rocket.chat/core-typings';
import { CredentialTokens } from '@rocket.chat/models';
import { Random } from '@rocket.chat/random';
import { Meteor } from 'meteor/meteor';
import _ from 'underscore';

import { logger } from './logger';
import { settings } from '../../../app/settings/server';

const RELAY_SCRIPT_NAME = 'relay.js';

// Hands the login token to the window that opened the popup, and to no other origin.
const relayScript = `const credentialToken = document.documentElement.dataset.rcCasToken;
if (credentialToken && window.opener) {
	window.opener.postMessage({ type: 'rc-cas-login', credentialToken }, window.location.origin);
}
window.close();`;

/**
 * Ends the CAS popup. When a login token is given, the popup relays it to the window that opened it.
 */
const closePopup = function (res: ServerResponse, loginToken?: string): void {
	res.writeHead(200, { 'Content-Type': 'text/html' });
	// The CSP only allows hash-listed inline scripts, so the token travels in an attribute and a same-origin script relays it.
	const content = loginToken
		? `<html data-rc-cas-token="${loginToken}"><head><script src="${RELAY_SCRIPT_NAME}"></script></head></html>`
		: '<html><head><script>window.close()</script></head></html>';
	res.end(content, 'utf-8');
};

const serveRelayScript = function (res: ServerResponse): void {
	res.writeHead(200, { 'Content-Type': 'application/javascript', 'Cache-Control': 'no-store' });
	res.end(relayScript, 'utf-8');
};

type IncomingMessageWithUrl = RequiredField<IncomingMessage, 'url'>;

const casTicket = function (req: IncomingMessageWithUrl, serviceToken: string, callback: (loginToken?: string) => void): void {
	// get configuration
	if (!settings.get('CAS_enabled')) {
		logger.error('Got ticket validation request, but CAS is not enabled');
		callback();
	}

	// get ticket and validate.
	const parsedUrl = url.parse(req.url, true);
	const ticketId = parsedUrl.query.ticket as string;
	const baseUrl = settings.get<string>('CAS_base_url');
	const version = parseFloat(settings.get('CAS_version') ?? '1.0') as 1.0 | 2.0;
	const appUrl = Meteor.absoluteUrl().replace(/\/$/, '') + __meteor_runtime_config__.ROOT_URL_PATH_PREFIX;
	logger.debug({ msg: 'Using CAS_base_url', baseUrl });

	validate(
		{
			base_url: baseUrl,
			version,
			service: `${appUrl}/_cas/${serviceToken}`,
		},
		ticketId,
		async (err, status, username, details) => {
			let loginToken: string | undefined;
			if (err) {
				logger.error({ msg: 'error when trying to validate', err });
			} else if (status) {
				logger.info({ msg: 'Validated user', username });
				const userInfo: Partial<ICredentialToken['userInfo']> = { username: username as string };

				// CAS 2.0 attributes handling
				if (details?.attributes) {
					_.extend(userInfo, { attributes: details.attributes });
				}
				loginToken = Random.id();
				await CredentialTokens.create(loginToken, userInfo);
			} else {
				logger.error({ msg: 'Unable to validate ticket', ticketId });
			}
			// logger.debug("Received response: " + JSON.stringify(details, null , 4));

			callback(loginToken);
		},
	);
};

export const middlewareCAS = function (req: IncomingMessage, res: ServerResponse, next: (err?: any) => void) {
	// Make sure to catch any exceptions because otherwise we'd crash
	// the runner
	try {
		if (!req.url) {
			throw new Error('Invalid request url');
		}

		const barePath = req.url.split('?')[0];
		const splitPath = barePath.split('/');

		// Any non-cas request will continue down the default
		// middlewares.
		if (splitPath[1] !== '_cas') {
			next();
			return;
		}

		const serviceToken = splitPath[2];
		if (!serviceToken) {
			closePopup(res);
			return;
		}

		if (serviceToken === RELAY_SCRIPT_NAME) {
			serveRelayScript(res);
			return;
		}

		// validate ticket
		casTicket(req as IncomingMessageWithUrl, serviceToken, (loginToken) => {
			closePopup(res, loginToken);
		});
	} catch (err) {
		logger.error({ msg: 'Unexpected error', err });
		closePopup(res);
	}
};
