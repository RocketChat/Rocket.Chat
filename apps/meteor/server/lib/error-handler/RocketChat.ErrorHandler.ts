import { Settings } from '@rocket.chat/models';

import { throttledCounter } from '../../../lib/utils/throttledCounter';
import { settings } from '../../settings';
import { errorHandler } from './reportException';

const incException = throttledCounter((counter) => {
	Settings.incrementValueById('Uncaught_Exceptions_Count', counter, { returnDocument: 'after' })
		.then((value) => {
			if (value) {
				settings.set(value);
			}
		})
		.catch(console.error);
}, 10000);

process.on('unhandledRejection', (error) => {
	incException();

	if (error instanceof Error) {
		void errorHandler.trackError(error.message, error.stack);
	}

	console.error('=== UnHandledPromiseRejection ===');
	console.error(error);
	console.error('---------------------------------');
	console.error(
		'Setting EXIT_UNHANDLEDPROMISEREJECTION will cause the process to exit allowing your service to automatically restart the process',
	);
	console.error('Future node.js versions will automatically exit the process');
	console.error('=================================');

	if (process.env.TEST_MODE || process.env.NODE_ENV === 'development' || process.env.EXIT_UNHANDLEDPROMISEREJECTION) {
		process.exit(1);
	}
});

process.on('uncaughtException', async (error) => {
	incException();

	console.error('=== UnCaughtException ===');
	console.error(error);
	console.error('-------------------------');
	console.error('===========================');

	void errorHandler.trackError(error.message, error.stack);

	if (process.env.TEST_MODE || process.env.NODE_ENV === 'development' || process.env.EXIT_UNHANDLEDPROMISEREJECTION) {
		process.exit(1);
	}
});
