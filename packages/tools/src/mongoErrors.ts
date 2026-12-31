const MongoErrorCode = {
	CursorNotFound: 43,
	DuplicateKey: 11000,
} as const;

// by code rather than `instanceof` since the driver that raises the error is not the copy of `mongodb` callers can import.
const isObjectWithCode = (error: unknown, code: number): boolean =>
	typeof error === 'object' && error !== null && 'code' in error && error.code === code;

const isObjectWithWriteErrors = (error: unknown): error is { writeErrors: unknown[] } =>
	typeof error === 'object' && error !== null && 'writeErrors' in error && Array.isArray(error.writeErrors) && !!error.writeErrors.length;

export const isDuplicateKeyMongoError = (error: unknown): boolean => {
	if (isObjectWithWriteErrors(error)) {
		return error.writeErrors.every((writeError) => isObjectWithCode(writeError, MongoErrorCode.DuplicateKey));
	}

	return isObjectWithCode(error, MongoErrorCode.DuplicateKey);
};

export const isCursorNotFoundMongoError = (error: unknown): boolean => isObjectWithCode(error, MongoErrorCode.CursorNotFound);
