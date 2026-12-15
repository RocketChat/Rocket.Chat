import assert from 'node:assert';
import { describe, it } from 'node:test';

import { AppsEngineException } from '@rocket.chat/apps-engine/definition/exceptions';

import { ErrorCode, toServerErrorData, toServerErrorMessage } from '../../src/framing/errors';
import { JsonRpcError } from '../../src/framing/jsonrpc';

describe('ErrorCode', () => {
	it('keeps the code of an Apps-Engine exception equal to the one apps-engine defines', () => {
		assert.strictEqual(ErrorCode.APPS_ENGINE_EXCEPTION, AppsEngineException.JSONRPC_ERROR_CODE);
	});

	it('holds each code once', () => {
		const codes = Object.values(ErrorCode);

		assert.strictEqual(new Set(codes).size, codes.length);
	});

	it('puts the context of a standard-code error in data.detail', () => {
		assert.deepStrictEqual(JsonRpcError.invalidParams({ field: 'a' }).data, { detail: { field: 'a' } });
		assert.strictEqual('data' in JsonRpcError.methodNotFound(), false);
	});

	it('keeps the identity of a thrown Error in the data of SERVER_ERROR, never the Error itself', () => {
		const data = toServerErrorData(new TypeError('boom'));

		assert.strictEqual(data.name, 'TypeError');
		assert.strictEqual(typeof data.stack, 'string');
		assert.strictEqual(data instanceof Error, false);
	});

	it('rejects a code outside the set', () => {
		// @ts-expect-error 1000 is not an ErrorCode
		assert.strictEqual(new JsonRpcError('x', 1000).code, 1000);
	});

	it('gives an empty data to a thrown value that is not an Error', () => {
		for (const thrown of ['text', null, undefined, { stack: 'fake' }, Object.create(null)]) {
			assert.deepStrictEqual(toServerErrorData(thrown), {});
		}
	});
});

describe('toServerErrorMessage', () => {
	it('reads the message of an Error', () => {
		assert.strictEqual(toServerErrorMessage(new Error('room not found')), 'room not found');
	});

	it('turns any other thrown value into text', () => {
		assert.strictEqual(toServerErrorMessage('plain failure'), 'plain failure');
		assert.strictEqual(toServerErrorMessage(null), 'null');
		assert.strictEqual(toServerErrorMessage(undefined), 'undefined');
		assert.strictEqual(toServerErrorMessage({ reason: 'nope' }), '[object Object]');
	});

	it('keeps the text message of an object that is not an Error', () => {
		assert.strictEqual(toServerErrorMessage({ name: 'Legacy', message: 'kept' }), 'kept');
	});

	it('does not throw on a value that String cannot convert', () => {
		assert.strictEqual(toServerErrorMessage(Object.create(null)), '[object Object]');
		assert.strictEqual(toServerErrorMessage(Symbol('s')), 'Symbol(s)');
		assert.strictEqual(
			toServerErrorMessage({
				toString() {
					throw new Error('no text');
				},
			}),
			'[object Object]',
		);
	});
});
