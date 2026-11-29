import assert from 'node:assert';
import { describe, it } from 'node:test';

import { isDmListProps } from './DmListProps';

describe('DmListProps (definition/rest/v1)', () => {
	describe('isDmListProps', () => {
		it('should return true with no params', () => {
			assert.equal(isDmListProps({}), true);
		});

		it('should return true with every param the handler reads, as query strings', () => {
			assert.equal(isDmListProps({ sort: '{"name":1}', count: '25', offset: '0' }), true);
		});

		it('should return true with an extra param', () => {
			assert.equal(isDmListProps({ fields: '{"name":1}' }), true);
		});

		it('should return false with a negative offset', () => {
			assert.equal(isDmListProps({ offset: '-1' }), false);
		});
	});
});
