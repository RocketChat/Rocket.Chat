import { describe, it } from 'node:test';

import { expect } from 'chai';

import { request } from '../../data/api-data';
import { apps } from '../../data/apps/apps-data';
import { IS_EE } from '../../e2e/config/constants';

(IS_EE ? describe : describe.skip)('Apps - GET /apps/count and GET /apps/actionButtons', () => {
	it('should return the enabled app counts and limits without credentials', async () => {
		const res = await request.get(apps('/count')).expect(200).expect('Content-Type', 'application/json');

		expect(res.body).to.have.property('success', true);
		for (const key of ['totalMarketplaceEnabled', 'totalPrivateEnabled', 'maxMarketplaceApps', 'maxPrivateApps']) {
			expect(res.body).to.have.property(key).that.is.a('number');
		}
	});

	it('should return the registered action buttons as a bare array without credentials', async () => {
		const res = await request.get(apps('/actionButtons')).expect(200).expect('Content-Type', 'application/json');

		expect(res.body).to.be.an('array');
	});
});
