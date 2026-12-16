import * as assert from 'node:assert';
import { beforeEach, describe, it, after } from 'node:test';

import { AppObjectRegistry } from '../../../AppObjectRegistry';
import { createHostClient } from '../../host';
import type * as Messenger from '../../messenger';
import { Http } from '../http';
import { createRecordingSender } from './helpers/parityHarness';

describe('Http accessor error handling integration', () => {
	let http: Http;
	/** What the host answers to the next call; each test replaces it. */
	let send: typeof Messenger.sendRequest;

	beforeEach(() => {
		AppObjectRegistry.clear();
		AppObjectRegistry.set('id', 'test-app-id');

		const mockHttpExtend = {
			getDefaultHeaders: () => new Map(),
			getDefaultParams: () => new Map(),
			getPreRequestHandlers: () => [],
			getPreResponseHandlers: () => [],
		};

		const mockRead = {};
		const mockPersistence = {};

		send = () => Promise.resolve({}) as any;
		http = new Http(
			mockRead as any,
			mockPersistence as any,
			mockHttpExtend as any,
			createHostClient((request) => send(request)),
		);
	});

	after(() => {
		AppObjectRegistry.clear();
	});

	it('sends http.call with the method, the url and the request, and no app id', async () => {
		const rec = createRecordingSender({ 'http.call': { statusCode: 200 } });
		send = rec.sender;

		const response = await http.post('https://api.example.com/create', { data: { name: 'test' } });

		assert.deepStrictEqual(rec.emitted(), [
			{
				method: 'http.call',
				params: {
					info: { method: 'post', url: 'https://api.example.com/create', request: { data: { name: 'test' }, headers: {}, params: {} } },
				},
			},
		]);
		assert.deepStrictEqual(response, { statusCode: 200 });
	});

	describe('HTTP method error handling', () => {
		it('formats JSON-RPC errors correctly for GET requests', async () => {
			send = () =>
				Promise.reject({
					error: {
						message: 'HTTP GET request failed',
						code: 404,
					},
				});

			await assert.rejects(() => http.get('https://api.example.com/data'), { message: 'HTTP GET request failed' });
		});

		it('formats JSON-RPC errors correctly for POST requests', async () => {
			send = () =>
				Promise.reject({
					error: {
						message: 'HTTP POST request validation failed',
						code: 400,
					},
				});

			await assert.rejects(() => http.post('https://api.example.com/create', { data: { name: 'test' } }), {
				message: 'HTTP POST request validation failed',
			});
		});

		it('formats JSON-RPC errors correctly for PUT requests', async () => {
			send = () =>
				Promise.reject({
					error: {
						message: 'HTTP PUT request unauthorized',
						code: 401,
					},
				});

			await assert.rejects(() => http.put('https://api.example.com/update/123', { data: { name: 'updated' } }), {
				message: 'HTTP PUT request unauthorized',
			});
		});

		it('formats JSON-RPC errors correctly for DELETE requests', async () => {
			send = () =>
				Promise.reject({
					error: {
						message: 'HTTP DELETE request forbidden',
						code: 403,
					},
				});

			await assert.rejects(() => http.del('https://api.example.com/delete/123'), { message: 'HTTP DELETE request forbidden' });
		});

		it('formats JSON-RPC errors correctly for PATCH requests', async () => {
			send = () =>
				Promise.reject({
					error: {
						message: 'HTTP PATCH request conflict',
						code: 409,
					},
				});

			await assert.rejects(() => http.patch('https://api.example.com/patch/123', { data: { status: 'active' } }), {
				message: 'HTTP PATCH request conflict',
			});
		});
	});

	describe('Error instance passthrough', () => {
		it('passes through existing Error instances unchanged for HTTP requests', async () => {
			const originalError = new Error('Network timeout error');
			send = () => Promise.reject(originalError);

			await assert.rejects(() => http.get('https://api.example.com/data'), { message: 'Network timeout error' });
		});
	});

	describe('Unknown error handling', () => {
		it('wraps unknown object errors with default message for HTTP requests', async () => {
			const unknownError = {
				status: 'failed',
				details: 'Something went wrong',
				timestamp: Date.now(),
			};
			send = () => Promise.reject(unknownError);

			await assert.rejects(() => http.get('https://api.example.com/data'), { message: 'An unknown error occurred' });
		});

		it('wraps string errors with default message for HTTP requests', async () => {
			const stringError = 'Connection refused';
			send = () => Promise.reject(stringError);

			await assert.rejects(() => http.get('https://api.example.com/data'), { message: 'An unknown error occurred' });
		});

		it('wraps null/undefined errors with default message for HTTP requests', async () => {
			send = () => Promise.reject(null);

			await assert.rejects(() => http.get('https://api.example.com/data'), { message: 'An unknown error occurred' });
		});
	});
});
