import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { validateBadRequestErrorResponse } from './Ajv';

describe('BadRequestErrorResponseSchema', () => {
	it('accepts client-safe failure envelopes', () => {
		assert.equal(
			validateBadRequestErrorResponse({
				success: false,
				error: 'invalid-request',
				errorType: 'error-invalid-request',
				isClientSafe: true,
			}),
			true,
		);
	});
});
