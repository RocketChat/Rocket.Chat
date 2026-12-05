import assert from 'node:assert';
import { describe, it } from 'node:test';

import { ajv } from './Ajv';
import { abacCreationAttributesSchema } from './abacCreationAttributes';

const isCreationAttributes = ajv.compile(abacCreationAttributesSchema);

describe('abacCreationAttributesSchema', () => {
	// Attributes generated from a security policy, and the directory values they are matched against, name levels
	// such as "TOP SECRET": a room creator must be able to pick them.
	it('accepts values with inner spaces', () => {
		assert.equal(isCreationAttributes({ classification: ['TOP SECRET'], operation: ['POLAR DAWN', 'HARBOUR GUARD'] }), true);
	});

	it('rejects values padded with spaces or carrying other characters', () => {
		assert.equal(isCreationAttributes({ classification: [' SECRET'] }), false);
		assert.equal(isCreationAttributes({ classification: ['SECRET '] }), false);
		assert.equal(isCreationAttributes({ classification: ['bad*value'] }), false);
		assert.equal(isCreationAttributes({ classification: ['TOP\nSECRET'] }), false);
	});

	it('keeps keys free of spaces', () => {
		assert.equal(isCreationAttributes({ 'special category': ['INTEL'] }), false);
	});
});
