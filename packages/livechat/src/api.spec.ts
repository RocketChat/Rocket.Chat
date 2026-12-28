import { RestClientError } from '@rocket.chat/api-client';

import { rejectWithErrorBody } from './lib/rejectWithErrorBody';

// The real client opens a connection as it is created; only its REST client is under test.
jest.mock('@rocket.chat/ddp-client', () => {
	const { RestClient } = jest.requireActual('@rocket.chat/api-client');
	return { LivechatClientImpl: { create: () => ({ rest: new RestClient({ baseUrl: 'http://localhost:3000/api' }) }) } };
});

// jsdom has no fetch Response; this covers what the REST client reads from one.
class FakeResponse {
	readonly ok: boolean;

	constructor(
		private readonly body: unknown,
		readonly status: number,
	) {
		this.ok = status >= 200 && status < 300;
	}

	async json() {
		return this.body;
	}

	clone() {
		return this;
	}
}

(globalThis as any).Response = FakeResponse;

const respond = (status: number, body: unknown) => {
	globalThis.fetch = jest.fn(async () => new FakeResponse(body, status) as unknown as Response);
};

describe('Livechat.rest', () => {
	let Livechat: typeof import('./api').Livechat;

	beforeAll(async () => {
		window.SERVER_URL = 'http://localhost:3000';
		({ Livechat } = await import('./api'));
	});

	it('rejects a failed request with the response and the body it carried', async () => {
		const body = { success: false, error: 'error-not-allowed' };
		respond(403, body);

		const error = await Livechat.rest.get('/v1/livechat/config', { token: 'visitor-token' }).catch((e) => e);

		expect(error).toBeInstanceOf(RestClientError);
		expect(error.status).toBe(403);
		expect(error.response).toBeInstanceOf(FakeResponse);
		expect(error.body).toBe(body);
	});

	it('rejects with the body alone for a caller that asks for it', async () => {
		const body = { success: false, error: 'error-not-allowed' };
		respond(403, body);

		await expect(Livechat.rest.get('/v1/livechat/config', { token: 'visitor-token' }).catch(rejectWithErrorBody)).rejects.toBe(body);
	});

	it('resolves a successful request with its body', async () => {
		const body = { success: true, config: {} };
		respond(200, body);

		await expect(Livechat.rest.get('/v1/livechat/config', { token: 'visitor-token' })).resolves.toBe(body);
	});
});
