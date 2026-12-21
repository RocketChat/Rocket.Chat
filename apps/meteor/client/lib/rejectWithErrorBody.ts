import { RestClientError } from '@rocket.chat/api-client';

/**
 * Keeps a caller that reads the failure body off the rejection working, until it reads the `RestClientError` instead.
 * Temporary: a call that is given this is one still to be moved.
 */
export const rejectWithErrorBody = (error: unknown): never => {
	throw error instanceof RestClientError ? error.body : error;
};
