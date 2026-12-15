import * as assert from 'node:assert';
import { describe, it } from 'node:test';

import { toErrorText } from '../errorText';

describe('toErrorText', () => {
	it('returns the stack of an Error', () => {
		const error = new Error('boom');

		assert.strictEqual(toErrorText(error), error.stack);
	});

	it('returns the inspected value of an Error without a stack', () => {
		const error = new Error('boom');
		error.stack = '';

		assert.match(toErrorText(error), /boom/);
	});

	it('returns a string as it is', () => {
		assert.strictEqual(toErrorText('plain'), 'plain');
	});

	it('returns the text of null and undefined', () => {
		assert.strictEqual(toErrorText(null), 'null');
		assert.strictEqual(toErrorText(undefined), 'undefined');
	});

	it('returns the text of a plain object', () => {
		assert.strictEqual(toErrorText({ reason: 'nope' }), "{ reason: 'nope' }");
	});

	it('returns a string for a value that cannot be serialized', () => {
		const circular: Record<string, unknown> = {};
		circular.self = circular;

		assert.strictEqual(typeof toErrorText(circular), 'string');
		assert.strictEqual(typeof toErrorText(Object.create(null)), 'string');
		assert.strictEqual(typeof toErrorText(Symbol('s')), 'string');
		assert.strictEqual(
			typeof toErrorText({
				get boom() {
					throw new Error('getter');
				},
			}),
			'string',
		);
	});
});
