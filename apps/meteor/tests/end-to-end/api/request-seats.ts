import { before, describe, it } from 'node:test';

import { expect } from 'chai';

import { credentials, getCredentials, request } from '../../data/api-data';

const CONTACT_SALES_URL = 'https://go.rocket.chat/i/contact-sales';

const withoutQuery = (location: string) => {
	const url = new URL(location);
	return `${url.origin}${url.pathname}`;
};

describe('[Request seats]', () => {
	before((_t, done) => getCredentials(done));

	for (const path of ['/requestSeats', '/links/manage-subscription']) {
		describe(path, () => {
			it('should redirect an anonymous request to the sales contact page, with the query it was given', async () => {
				const res = await request.get(path).query({ seats: '5' }).expect(302);
				const location = new URL(res.headers.location);

				expect(withoutQuery(res.headers.location)).to.equal(CONTACT_SALES_URL);
				expect(location.searchParams.get('seats')).to.equal('5');
				expect(res.headers).to.have.property('access-control-allow-origin', '*');
				expect(res.headers).to.not.have.property('x-powered-by');
			});

			it('should still redirect when the session cookie signs in a cloud manager and the checkout lookup fails', async () => {
				await request
					.get(path)
					.set('Cookie', `rc_uid=${credentials['X-User-Id']}; rc_token=${credentials['X-Auth-Token']}`)
					.expect(302)
					.expect('Location', /^https:\/\//);
			});

			it('should redirect ahead of the browser check', async () => {
				const res = await request.get(path).set('Cookie', 'browser_version_check=force').expect(302);

				expect(withoutQuery(res.headers.location)).to.equal(CONTACT_SALES_URL);
			});

			it('should hand a path under it that it does not serve on to the web client', async () => {
				await request.get(`${path}/unknown`).expect(200).expect('Content-Type', 'text/html; charset=utf-8');
			});
		});
	}
});
