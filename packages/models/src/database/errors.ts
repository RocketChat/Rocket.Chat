import { MongoBulkWriteError, MongoServerError } from 'mongodb';

const MongoErrorCode = {
	CursorNotFound: 43,
	DuplicateKey: 11000,
	IndexNotFound: 27,
} as const;

const isObjectWithCode = (error: unknown, code: number): boolean =>
	typeof error === 'object' && error !== null && 'code' in error && error.code === code;

export const isDuplicateKeyMongoError = (error: unknown): error is MongoServerError => {
	if (!(error instanceof MongoServerError)) {
		return false;
	}

	if (error instanceof MongoBulkWriteError && Array.isArray(error.writeErrors) && error.writeErrors.length) {
		return error.writeErrors.every((writeError) => isObjectWithCode(writeError, MongoErrorCode.DuplicateKey));
	}

	return error.code === MongoErrorCode.DuplicateKey;
};

export const isCursorNotFoundMongoError = (error: unknown): error is MongoServerError =>
	error instanceof MongoServerError && error.code === MongoErrorCode.CursorNotFound;

export const isIndexNotFoundMongoError = (error: unknown): error is MongoServerError =>
	error instanceof MongoServerError && error.code === MongoErrorCode.IndexNotFound;
