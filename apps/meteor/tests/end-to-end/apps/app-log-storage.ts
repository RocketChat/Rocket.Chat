import { after, before, describe, it } from 'node:test';

import { expect } from 'chai';

import { getCredentials, request, credentials } from '../../data/api-data';
import { apps } from '../../data/apps/apps-data';
import { installTestApp, cleanupApps } from '../../data/apps/helper';
import { updatePermission } from '../../data/permissions.helper';
import { IS_EE } from '../../e2e/config/constants';

(IS_EE ? describe : describe.skip)('Apps - Log storage policy', () => {
	let appId: string;

	before((_t, done) => getCredentials(done));

	before(async () => {
		await cleanupApps();
		const app = await installTestApp();
		appId = app.id;
	});

	after(() => Promise.all([cleanupApps(), updatePermission('manage-apps', ['admin'])]));

	it('stores every log until the admin chooses otherwise', async () => {
		const res = await request
			.get(apps(`/${appId}/log-storage`))
			.set(credentials)
			.expect(200);

		expect(res.body).to.deep.equal({ policy: 'all', success: true });
	});

	it("applies the admin's policy and reports it on later reads", async () => {
		const res = await request
			.post(apps(`/${appId}/log-storage`))
			.set(credentials)
			.send({ policy: 'errors' })
			.expect(200);

		expect(res.body).to.deep.equal({ policy: 'errors', success: true });

		const read = await request
			.get(apps(`/${appId}/log-storage`))
			.set(credentials)
			.expect(200);

		expect(read.body).to.deep.equal({ policy: 'errors', success: true });
	});

	it('rejects a null policy', async () => {
		const res = await request
			.post(apps(`/${appId}/log-storage`))
			.set(credentials)
			.send({ policy: null })
			.expect(400);

		expect(res.body).to.have.a.property('success', false);
	});

	it('rejects an unknown policy', async () => {
		const res = await request
			.post(apps(`/${appId}/log-storage`))
			.set(credentials)
			.send({ policy: 'some' })
			.expect(400);

		expect(res.body).to.have.a.property('success', false);
	});

	it('rejects a body without a policy', async () => {
		const res = await request
			.post(apps(`/${appId}/log-storage`))
			.set(credentials)
			.send({})
			.expect(400);

		expect(res.body).to.have.a.property('success', false);
	});

	it('requires authentication', async () => {
		await request.get(apps(`/${appId}/log-storage`)).expect(401);
		await request
			.post(apps(`/${appId}/log-storage`))
			.send({ policy: 'none' })
			.expect(401);
	});

	it('requires the manage-apps permission', async () => {
		await updatePermission('manage-apps', []);

		try {
			await request
				.get(apps(`/${appId}/log-storage`))
				.set(credentials)
				.expect(403);
			await request
				.post(apps(`/${appId}/log-storage`))
				.set(credentials)
				.send({ policy: 'none' })
				.expect(403);
		} finally {
			await updatePermission('manage-apps', ['admin']);
		}

		const res = await request
			.get(apps(`/${appId}/log-storage`))
			.set(credentials)
			.expect(200);
		expect(res.body).to.have.a.property('policy', 'errors');
	});

	it('returns 404 for an unknown app', async () => {
		await request.get(apps('/non-existent-app-id/log-storage')).set(credentials).expect(404);
		await request.post(apps('/non-existent-app-id/log-storage')).set(credentials).send({ policy: 'none' }).expect(404);
	});
});
