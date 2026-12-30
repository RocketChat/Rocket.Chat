import { getConnection, openConnection } from '@rocket.chat/models';

const { MONGO_URL, MONGO_OPTIONS } = process.env;

const parseMongoOptions = (options: string): object => {
	try {
		return JSON.parse(options) as object;
	} catch (error) {
		throw new Error('Invalid MONGO_OPTIONS environment variable: must be valid JSON.', { cause: error });
	}
};

const { client } = openConnection({
	...(!MONGO_URL?.includes('retryWrites') && { retryWrites: false }),
	ignoreUndefined: false,
	...(MONGO_OPTIONS !== undefined && parseMongoOptions(MONGO_OPTIONS)),
});

// Built from the driver's parsed options, which never hold the credentials.
export const describeMongoServer = (): string => {
	const { hosts, dbName, replicaSet } = client.options;
	return `${hosts.join(',')}/${dbName}${replicaSet ? ` (replica set ${replicaSet})` : ''}`;
};

console.log(`Connecting to MongoDB at ${describeMongoServer()}`);
void getConnection().then(() => console.log(`Connected to MongoDB at ${describeMongoServer()}`));
