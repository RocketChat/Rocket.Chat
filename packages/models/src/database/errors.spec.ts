import type { BulkWriteResult, WriteError } from 'mongodb';
import { MongoBulkWriteError, MongoServerError } from 'mongodb';

import { isCursorNotFoundMongoError, isDuplicateKeyMongoError, isIndexNotFoundMongoError } from './errors';

const MongoErrorCode = {
	CursorNotFound: 43,
	DocumentValidationFailure: 121,
	DuplicateKey: 11000,
	IndexNotFound: 27,
} as const;

const mongoError = (code: unknown) => new MongoServerError({ message: 'mongo error', code });

const bulkError = (code: unknown, writeErrors: unknown[]) =>
	new MongoBulkWriteError({ message: 'mongo error', code, writeErrors: writeErrors as WriteError[] }, {} as BulkWriteResult);

describe('isCursorNotFoundMongoError', () => {
	test.each([
		['matching code', mongoError(MongoErrorCode.CursorNotFound), true],
		['plain object with matching code', { code: MongoErrorCode.CursorNotFound }, false],
		['different code', mongoError(MongoErrorCode.DuplicateKey), false],
		['same code as a string', mongoError(String(MongoErrorCode.CursorNotFound)), false],
		['error without code', new Error('cursor not found'), false],
		['null', null, false],
		['undefined', undefined, false],
		['number', MongoErrorCode.CursorNotFound, false],
	])('%s', (_case, error, expected) => {
		expect(isCursorNotFoundMongoError(error)).toBe(expected);
	});
});

describe('isDuplicateKeyMongoError', () => {
	test.each([
		['single write', mongoError(MongoErrorCode.DuplicateKey), true],
		['single write with another code', mongoError(MongoErrorCode.CursorNotFound), false],
		[
			'plain error with the duplicate key code',
			Object.assign(new Error('E11000 duplicate key error'), { code: MongoErrorCode.DuplicateKey }),
			false,
		],
		[
			'bulk write where every write error is a duplicate',
			bulkError(MongoErrorCode.DuplicateKey, [{ code: MongoErrorCode.DuplicateKey }, { code: MongoErrorCode.DuplicateKey }]),
			true,
		],
		[
			'bulk write where only the first write error is a duplicate',
			bulkError(MongoErrorCode.DuplicateKey, [{ code: MongoErrorCode.DuplicateKey }, { code: MongoErrorCode.DocumentValidationFailure }]),
			false,
		],
		[
			'bulk write with a write error that is not an object',
			bulkError(MongoErrorCode.DuplicateKey, [{ code: MongoErrorCode.DuplicateKey }, null]),
			false,
		],
		['bulk write with no write errors', bulkError(MongoErrorCode.DuplicateKey, []), true],
		['message mentioning E11000 without a code', new Error('E11000 duplicate key error collection'), false],
		['null', null, false],
	])('%s', (_case, error, expected) => {
		expect(isDuplicateKeyMongoError(error)).toBe(expected);
	});
});

describe('isIndexNotFoundMongoError', () => {
	test.each([
		['matching code', mongoError(MongoErrorCode.IndexNotFound), true],
		['plain object with matching code', { code: MongoErrorCode.IndexNotFound, codeName: 'IndexNotFound' }, false],
		['different code', mongoError(MongoErrorCode.DuplicateKey), false],
		['null', null, false],
	])('%s', (_case, error, expected) => {
		expect(isIndexNotFoundMongoError(error)).toBe(expected);
	});
});
