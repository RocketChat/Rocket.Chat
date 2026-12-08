import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import { Hono } from 'hono';
import sinon from 'sinon';

import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';
import type { TypedOptions } from '../../definition';

const hasAll = sinon.stub<unknown[], Promise<boolean>>();
const hasAny = sinon.stub<unknown[], Promise<boolean>>();
const handler = sinon.stub();

const userId = 'user-id';

let permissionsMiddleware: typeof import('./permissions').permissionsMiddleware;

const send = (permissionsRequired: unknown, { user = { _id: userId }, method = 'GET' }: { user?: unknown; method?: string } = {}) => {
	const app = new Hono();
	app.use(async (c, next) => {
		c.set('user' as never, user as never);
		await next();
	});
	app.use(permissionsMiddleware({ permissionsRequired } as TypedOptions));
	app.all('/', (c) => {
		handler();
		return c.text('handled');
	});

	return app.request('/', { method });
};

describe('permissionsMiddleware', () => {
	before(() => {
		mock.module('../../api', {
			exports: {
				API: {
					v1: {
						unauthorized: (msg: string) => ({ statusCode: 401, body: { success: false, error: msg } }),
						forbidden: (msg: string) => ({ statusCode: 403, body: { success: false, error: msg } }),
						internalError: () => ({ statusCode: 500, body: { success: false, error: 'Internal server error' } }),
					},
				},
			},
		});
		mock.module('@rocket.chat/core-services', {
			exports: { Authorization: { hasAllPermission: hasAll, hasAtLeastOnePermission: hasAny } },
		});
		({ permissionsMiddleware } = requireFresh<typeof import('./permissions')>(
			require,
			'./permissions',
			'../../api.helpers',
			'../../../lib/authorization/hasPermission',
		));
	});
	after(() => mock.restoreAll());

	beforeEach(() => {
		hasAll.resetHistory();
		hasAny.resetHistory();
		handler.resetHistory();
		hasAll.resolves(false);
		hasAny.resolves(false);
	});

	it('should let the request through when the route requires no permission', async () => {
		const response = await send(undefined, { user: null });

		expect(response.status).to.equal(200);
		expect(hasAll.called).to.be.false;
	});

	it('should answer 401 to an anonymous request on a protected route', async () => {
		const response = await send({ '*': { operation: 'hasAll', permissions: ['view-logs'] } }, { user: null });

		expect(response.status).to.equal(401);
		expect(hasAll.called).to.be.false;
		expect(handler.called).to.be.false;
	});

	it('should run the route when the user has every permission', async () => {
		hasAll.resolves(true);

		const response = await send({ '*': { operation: 'hasAll', permissions: ['view-logs', 'manage-apps'] } });

		expect(response.status).to.equal(200);
		sinon.assert.calledWithExactly(hasAll, userId, ['view-logs', 'manage-apps'], undefined);
		expect(handler.callCount).to.equal(1);
	});

	it('should run the route when the user has one of the permissions', async () => {
		hasAny.resolves(true);

		const response = await send({ '*': { operation: 'hasAny', permissions: ['view-logs', 'manage-apps'] } });

		expect(response.status).to.equal(200);
		sinon.assert.calledWithExactly(hasAny, userId, ['view-logs', 'manage-apps'], undefined);
		expect(hasAll.called).to.be.false;
	});

	it('should answer 403 and not run the route when the user lacks the permission', async () => {
		const response = await send({ '*': { operation: 'hasAll', permissions: ['view-logs'] } });

		expect(response.status).to.equal(403);
		expect(handler.called).to.be.false;
	});

	it('should prefer the permissions of the request method over the ones for any method', async () => {
		hasAll.resolves(true);

		await send(
			{
				'*': { operation: 'hasAll', permissions: ['read-thing'] },
				'POST': { operation: 'hasAll', permissions: ['write-thing'] },
			},
			{ method: 'POST' },
		);

		sinon.assert.calledWithExactly(hasAll, userId, ['write-thing'], undefined);
	});

	it('should refuse a method the route lists no permissions for', async () => {
		hasAll.resolves(true);

		const response = await send({ GET: { operation: 'hasAll', permissions: ['read-thing'] } }, { method: 'DELETE' });

		expect(response.status).to.equal(403);
		expect(handler.called).to.be.false;
	});

	it('should refuse a route with an unknown permission operation', async () => {
		hasAll.resolves(true);
		hasAny.resolves(true);

		const response = await send({ '*': { operation: 'hasNone', permissions: ['view-logs'] } });

		expect(response.status).to.equal(403);
		expect(handler.called).to.be.false;
	});

	it('should run the route when the method lists an empty set of permissions', async () => {
		const response = await send({ '*': { operation: 'hasAll', permissions: [] } });

		expect(response.status).to.equal(200);
		expect(hasAll.called).to.be.false;
	});

	it('should answer 500 and not run the route when permissions cannot be checked', async () => {
		hasAll.rejects(new Error('database is down'));

		const response = await send({ '*': { operation: 'hasAll', permissions: ['view-logs'] } });

		expect(response.status).to.equal(500);
		expect(await response.text()).to.not.include('database is down');
		expect(handler.called).to.be.false;
	});
});
