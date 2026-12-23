import assert from 'node:assert';
import { describe, it } from 'node:test';

import { isAISearchProps } from './aiSearch.js';

describe('AISearch (definition/rest/v1)', () => {
	describe('isAISearchProps', () => {
		for (const field of ['startDate', 'endDate']) {
			it(`should accept ${field} as a date-time`, () => {
				assert.equal(isAISearchProps({ query: 'q', [field]: '2026-01-31T00:00:00Z' }), true);
			});

			it(`should accept ${field} as a date`, () => {
				assert.equal(isAISearchProps({ query: 'q', [field]: '2026-01-31' }), true);
			});

			it(`should accept ${field} as an empty string`, () => {
				assert.equal(isAISearchProps({ query: 'q', [field]: '' }), true);
			});

			it(`should reject ${field} when it is not a date`, () => {
				assert.equal(isAISearchProps({ query: 'q', [field]: 'yesterday' }), false);
			});
		}
	});
});
