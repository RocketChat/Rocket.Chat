import { before, describe, it } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';

import { getSeatsRequestLink } from './getSeatsRequestLink';

const BASE_URL = 'https://go.rocket.chat/i/contact-sales';

describe('getSeatsRequestLink', () => {
	before(() => {
		mockModel('Settings', {
			getValueById: async () => 'workspace-id',
			findSetupWizardSettings: () => ({ toArray: async () => [{ _id: 'Country', value: 'brazil' }] }),
		});
		mockModel('Users', { getActiveLocalUserCount: async () => 7 });
	});

	it('should add the workspace and the query to the link', async () => {
		const link = await getSeatsRequestLink(BASE_URL, { seats: '5' });

		expect(link).to.equal(`${BASE_URL}?workspaceId=workspace-id&activeUsers=7&country=brazil&seats=5`);
	});

	// The params are what the query parser builds from each query; the ones with a `toString` key are the ones String() cannot convert.
	for (const [query, params, expected] of [
		['seats=5&seats=6', { seats: ['5', '6'] }, '5,6'],
		['seats[count]=5', { seats: { count: '5' } }, '[object Object]'],
		['seats[toString]=5', { seats: { toString: '5' } }, '[object Object]'],
		['seats[toString]=5&seats[valueOf]=6', { seats: { toString: '5', valueOf: '6' } }, '[object Object]'],
		['seats[toString][count]=5', { seats: { toString: { count: '5' } } }, '[object Object]'],
		['seats[toString][]=5', { seats: { toString: ['5'] } }, '[object Object]'],
		['seats[0][toString]=5', { seats: [{ toString: '5' }] }, '[object Object]'],
		['seats[]=4&seats[][toString]=5', { seats: ['4', { toString: '5' }] }, '4,[object Object]'],
	] as const) {
		it(`should forward ${query} as seats=${expected}`, async () => {
			const link = new URL(await getSeatsRequestLink(BASE_URL, params));

			expect(link.searchParams.get('seats')).to.equal(expected);
		});
	}
});
