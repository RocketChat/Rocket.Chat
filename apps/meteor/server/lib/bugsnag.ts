import Bugsnag from '@bugsnag/js';
import { Logger } from '@rocket.chat/logger';
import { Meteor } from 'meteor/meteor';

import { Info } from '../../rocketchat.info';
import { settings } from '../settings';

const logger = new Logger('bugsnag');

const originalMeteorDebug = Meteor._debug;

export function notifyBugsnag(message: any, stack: any): void {
	if (!Bugsnag.isStarted()) {
		return;
	}

	if (stack instanceof Error) {
		Bugsnag.notify(stack, (event) => {
			event.context = message;
		});
		return;
	}

	if (typeof stack === 'string') {
		message += ` ${stack}`;
	}

	const error = new Error(message);
	error.stack = stack;
	Bugsnag.notify(error);
}

function _bugsnagDebug(message: any, stack: any, ...args: any): void {
	notifyBugsnag(message, stack);
	return originalMeteorDebug(message, stack, ...args);
}

settings.watch('Bugsnag_api_key', (value) => {
	if (!value) {
		return;
	}

	Bugsnag.start({
		apiKey: value as string,
		appVersion: Info.version,
		logger,
		metadata: Info,
	});

	Meteor._debug = _bugsnagDebug;
});
