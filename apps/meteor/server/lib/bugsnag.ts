import Bugsnag from '@bugsnag/js';
import { Logger } from '@rocket.chat/logger';

import { Info } from '../../rocketchat.info';
import { settings } from '../settings';

const logger = new Logger('bugsnag');

export function notifyBugsnag(message: string, stack: unknown): void {
	if (!Bugsnag.isStarted()) {
		return;
	}

	if (stack instanceof Error) {
		Bugsnag.notify(stack, (event) => {
			event.context = message;
		});
	} else {
		const details = typeof stack === 'string' ? stack : undefined;
		const error = new Error(details ? `${message} ${details}` : message);
		error.stack = details;
		Bugsnag.notify(error);
	}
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
});
