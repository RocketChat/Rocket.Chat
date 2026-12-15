import { toErrorText } from '@rocket.chat/apps/base-runtime/dist/lib/errorText';
import * as Messenger from '@rocket.chat/apps/base-runtime/dist/lib/messenger';

export default function registerErrorListeners() {
	process.on('uncaughtException', (error: unknown, origin: 'uncaughtException' | 'unhandledRejection') => {
		Messenger.sendNotification({
			method: `runtime.${origin}`,
			params: { error: toErrorText(error) },
		});
	});
}
