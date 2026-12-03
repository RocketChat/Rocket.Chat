import { before, describe, it } from 'node:test';

import { expect } from 'chai';

import { getCredentials, request } from '../../data/api-data';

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

			it('should keep answering after those requests', async () => {
				await request.get(path).query({ seats: '5' }).expect(302);
			});
		});
	}
});
