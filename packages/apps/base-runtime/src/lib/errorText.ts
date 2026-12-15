import { inspect } from 'node:util';

/**
 * The text that the host stores for an error that the subprocess did not catch. It never throws
 * and always returns a string, so the host never loses the report to a value it cannot read.
 */
export function toErrorText(error: unknown): string {
	try {
		if (typeof error === 'string') {
			return error;
		}

		if (error instanceof Error && error.stack) {
			return error.stack;
		}

		return inspect(error);
	} catch {
		return 'An error that cannot be shown';
	}
}
