/** A request the server answered with a failure: the response it sent, and the body that response carried. */
export class RestClientError extends Error {
	readonly response: Response;

	readonly body: unknown;

	constructor(response: Response, body: unknown) {
		super(`Request failed with status ${response.status}`);
		this.name = 'RestClientError';
		this.response = response;
		this.body = body;
	}

	get status(): number {
		return this.response.status;
	}
}
