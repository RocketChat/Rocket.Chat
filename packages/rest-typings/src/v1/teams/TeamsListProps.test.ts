import assert from 'node:assert';
import { describe, it } from 'node:test';

import { isTeamsListAllProps, isTeamsListProps } from './TeamsListProps';

describe('TeamsListProps (definition/rest/v1)', () => {
	describe('isTeamsListProps', () => {
		it('should return true with no params', () => {
			assert.equal(isTeamsListProps({}), true);
		});

		it('should return true with every param the handler reads, as query strings', () => {
			assert.equal(isTeamsListProps({ sort: '{"name":1}', count: '25', offset: '0' }), true);
		});

		it('should return true with an extra param', () => {
			assert.equal(isTeamsListProps({ query: '{}' }), true);
		});

		it('should return false with a count that is not a number', () => {
			assert.equal(isTeamsListProps({ count: 'abc' }), false);
		});
	});
});

describe('TeamsListAllProps (definition/rest/v1)', () => {
	it('should return true with no params', () => {
		assert.equal(isTeamsListAllProps({}), true);
	});

	it('should return true with every param the handler reads, as query strings', () => {
		assert.equal(isTeamsListAllProps({ count: '25', offset: '0' }), true);
	});

	it('should return true with an extra param', () => {
		assert.equal(isTeamsListAllProps({ query: '{}' }), true);
	});

	it('should return false with a count that is not a number', () => {
		assert.equal(isTeamsListAllProps({ count: 'abc' }), false);
	});
});
