import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

type Params = Record<string, unknown>;
type Route = { query?: (params: Params) => boolean; body?: (params: Params) => boolean; response: { 200: (body: Params) => boolean } };
type Action = (this: { userId: string; queryParams: Params; bodyParams: Params }) => Promise<Params>;

describe('Matrix delivery administration', () => {
	const read = sinon.stub();
	const retry = sinon.stub();
	const allowed = sinon.stub();
	const enabled = sinon.stub();
	const routes: Record<string, { options: Route; action: Action }> = {};
	const register = (name: string, options: Route, action: Action) => {
		routes[name] = { options, action };
	};
	const status = 'federation.delivery';
	const control = 'federation.delivery.retry';
	const request = (name: string, params: Params) =>
		routes[name].action.call({ userId: 'operator', queryParams: params, bodyParams: params });
	const input = { destination: 'peer.example:8448', sequence: 21, barrier: true };

	before(async () => {
		mock.module('@rocket.chat/federation-matrix', { exports: { federationSDK: { getDeliveryDestinations: read, retryDelivery: retry } } });
		mock.module('../../../server/lib/authorization/hasPermission', { exports: { hasPermissionAsync: allowed } });
		mock.module('../../../server/settings', { exports: { settings: { get: enabled } } });
		mock.module('../../../server/api/api', {
			exports: {
				API: {
					v1: {
						get: register,
						post: register,
						success: (body: Params) => ({ success: true, ...body }),
						forbidden: () => ({ status: 403 }),
						internalError: (message: string) => ({ status: 500, message }),
					},
				},
			},
		});
		// Register routes only after isolating the SDK and permission service.
		await import('./matrixDeliveryAdmin');
	});
	after(() => mock.restoreAll());

	it('refuses disabled workers and unprivileged sessions before touching a queue', async () => {
		enabled.returns(true);
		allowed.resolves(false);
		for (const name of [status, control]) expect(await request(name, input)).to.deep.equal({ status: 403 });
		allowed.withArgs('operator', 'edit-privileged-setting').resolves(true);
		enabled.returns(false);
		for (const name of [status, control]) expect(await request(name, input)).to.deep.equal({ status: 403 });
		sinon.assert.notCalled(read);
		sinon.assert.notCalled(retry);
	});

	it('rejects unsolicited fields, unsafe peer names and unbounded queries', () => {
		const { query } = routes[status].options;
		const { body } = routes[control].options;
		expect(query?.({})).to.equal(true);
		expect(query?.({ destination: '[::1]:8448' })).to.equal(true);
		expect(query?.({ limit: 101 })).to.equal(false);
		expect(query?.({ destination: 'peer', after: 'other' })).to.equal(false);
		expect(body?.(input)).to.equal(true);
		for (const invalid of [
			{ destination: 'https://other' },
			{ sequence: 0 },
			{ sequence: '1' },
			{ json: 'private-marker' },
			{ barrier: 'true' },
		]) {
			expect(body?.({ ...input, ...invalid })).to.equal(false);
		}
	});

	it('schedules only the inspected head and never exposes backend errors', async () => {
		enabled.returns(true);
		allowed.withArgs('operator', 'edit-privileged-setting').resolves(true);
		read.resolves({ destinations: [], more: false });
		const page = await request(status, { after: 'peer.example' });
		expect(routes[status].options.response[200](page)).to.equal(true);
		retry.withArgs(input.destination, input.sequence, true).resolves(true);
		retry.withArgs(input.destination, input.sequence - 1, true).resolves(false);
		expect(await request(control, input)).to.deep.equal({ success: true, scheduled: true });
		expect(await request(control, { ...input, sequence: 20 })).to.deep.equal({ success: true, scheduled: false });
		read.rejects(new Error('private-marker'));
		retry.rejects(new Error('private-marker'));
		for (const name of [status, control]) {
			const failure = await request(name, { ...input, sequence: 3 });
			expect(failure.status).to.equal(500);
			expect(JSON.stringify(failure)).not.to.include('private-marker');
		}
	});
});
