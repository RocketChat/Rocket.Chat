import { after, before, describe, it } from 'node:test';

import type { App } from '@rocket.chat/core-typings';
import { expect } from 'chai';

import { getCredentials, request, credentials } from '../../data/api-data';
import { appApiEndpointsTest } from '../../data/apps/app-packages';
import { apps } from '../../data/apps/apps-data';
import { cleanupApps, installLocalTestPackage } from '../../data/apps/helper';
import { adminUsername } from '../../data/user';
import { IS_EE } from '../../e2e/config/constants';

(IS_EE ? describe : describe.skip)('Apps - API endpoints', () => {
	let app: App;
	let privateBase: string;
	let hash: string;

	before((_t, done) => getCredentials(done));

	before(async () => {
		await cleanupApps();
		app = await installLocalTestPackage(appApiEndpointsTest);

		const response = await request.get(apps(`/${app.id}/apis`)).set(credentials);
		const { computedPath } = response.body.apis.find(({ path }: { path: string }) => path === 'private-echo');
		privateBase = computedPath.replace(/\/private-echo$/, '');
		hash = privateBase.slice(privateBase.lastIndexOf('/') + 1);
	});

	after(() => cleanupApps());

	describe('private endpoints', () => {
		it('should run the endpoint when the hash matches', async () => {
			const response = await request.get(`${privateBase}/private-echo`).query({ key: 'value' });

			expect(response.status).to.equal(200);
			expect(response.body).to.deep.equal({ username: null, hash, query: { key: 'value' } });
		});

		it('should pass the authenticated user to the endpoint', async () => {
			const response = await request.get(`${privateBase}/private-echo`).set(credentials);

			expect(response.status).to.equal(200);
			expect(response.body).to.have.property('username', adminUsername);
		});

		it('should return 404 when the hash does not match', async () => {
			const response = await request.get(`/api/apps/private/${app.id}/wrong-hash/private-echo`);

			expect(response.status).to.equal(404);
		});

		it('should return 404 when called through the public path', async () => {
			const response = await request.get(`/api/apps/public/${app.id}/private-echo`);

			expect(response.status).to.equal(404);
		});

		it('should return 404 for an app that is not installed', async () => {
			const response = await request.get(`/api/apps/private/not-installed/${hash}/private-echo`);

			expect(response.status).to.equal(404);
		});
	});

	describe('public endpoints', () => {
		it('should return 404 for an app that is not installed', async () => {
			const response = await request.get('/api/apps/public/not-installed/public-echo');

			expect(response.status).to.equal(404);
		});

		it('should return 404 for a path the app does not provide', async () => {
			const response = await request.get(`/api/apps/public/${app.id}/not-provided`);

			expect(response.status).to.equal(404);
		});
	});

	describe('endpoints that require authentication', () => {
		it('should return 401 without credentials', async () => {
			const response = await request.get(`/api/apps/public/${app.id}/public-auth-required`);

			expect(response.status).to.equal(401);
		});

		it('should run the endpoint with credentials', async () => {
			const response = await request.get(`/api/apps/public/${app.id}/public-auth-required`).set(credentials);

			expect(response.status).to.equal(200);
			expect(response.body).to.have.property('username', adminUsername);
		});
	});

	describe('endpoints that throw', () => {
		it('should answer a public endpoint with 500 and the error message', async () => {
			const response = await request.get(`/api/apps/public/${app.id}/public-throws`);

			expect(response.status).to.equal(500);
			expect(response.text).to.equal('app endpoint failed');
		});

		it('should answer a private endpoint with 500 and the error message', async () => {
			const response = await request.get(`${privateBase}/private-throws`);

			expect(response.status).to.equal(500);
			expect(response.text).to.equal('app endpoint failed');
		});
	});
});
