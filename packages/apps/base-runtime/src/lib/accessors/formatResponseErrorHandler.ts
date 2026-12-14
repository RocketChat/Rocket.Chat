import { types } from 'node:util';

import { isErrorObject } from '../jsonrpc';

export const formatErrorResponse = (error: any): Error => {
	if (isErrorObject(error) || typeof error?.error?.message === 'string') {
		return new Error(error.error.message);
	}

	if (types.isNativeError(error)) {
		return error;
	}

	return new Error('An unknown error occurred', { cause: error });
};
