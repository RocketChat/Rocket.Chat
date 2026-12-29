import { getConnection, openConnection } from '@rocket.chat/models';

const { MONGO_URL, MONGO_OPTIONS } = process.env;

const parseMongoOptions = (options: string): object => {
	try {
		return JSON.parse(options) as object;
	} catch (error) {
		throw new Error('Invalid MONGO_OPTIONS environment variable: must be valid JSON.', { cause: error });
	}
};

openConnection({
	...(!MONGO_URL?.includes('retryWrites') && { retryWrites: false }),
	ignoreUndefined: false,
	...(MONGO_OPTIONS !== undefined && parseMongoOptions(MONGO_OPTIONS)),
});

void getConnection();
