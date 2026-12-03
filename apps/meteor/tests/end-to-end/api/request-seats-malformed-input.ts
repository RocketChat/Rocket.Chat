import { before, describe, it } from 'node:test';

import { expect } from 'chai';

import { credentials, getCredentials, request } from '../../data/api-data';

const CONTACT_SALES_URL = 'https://go.rocket.chat/i/contact-sales';

const withoutQuery = (location: string) => {
	const url = new URL(location);
	return `${url.origin}${url.pathname}`;
};

describe('[Request seats] malformed input', () => {
	before((_t, done) => getCredentials(done));

	for (const path of ['/requestSeats', '/links/manage-subscription']) {
		describe(path, () => {
			it('should forward a query value that cannot be converted to a string as an object', async () => {
				const res = await request.get(`${path}?seats%5BtoString%5D=5`).expect(302);

				expect(withoutQuery(res.headers.location)).to.equal(CONTACT_SALES_URL);
				expect(new URL(res.headers.location).searchParams.get('seats')).to.equal('[object Object]');
			});

			// Meteor's cookie parser reads a `j:` cookie as JSON, so the token arrives as a number.
			it('should send a session cookie whose token is not a string to the sales contact page', async () => {
				const res = await request.get(path).set('Cookie', `rc_uid=${credentials['X-User-Id']}; rc_token=j:1`).expect(302);

				expect(withoutQuery(res.headers.location)).to.equal(CONTACT_SALES_URL);
			});

			it('should keep answering after those requests', async () => {
				await request.get(path).query({ seats: '5' }).expect(302);
			});
		});
	}
});
