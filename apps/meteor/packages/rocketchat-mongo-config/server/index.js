// A named import of @rocket.chat/models comes back undefined in this package; the namespace import does not.
import * as models from '@rocket.chat/models';
import { MongoInternals } from 'meteor/mongo';

const mongoConnectionOptions = {
	// add retryWrites=false if not present in MONGO_URL
	...(!process.env.MONGO_URL.includes('retryWrites') && { retryWrites: false }),
	ignoreUndefined: false,
};

const mongoOptionStr = process.env.MONGO_OPTIONS;
if (typeof mongoOptionStr !== 'undefined') {
	try {
		const mongoOptions = JSON.parse(mongoOptionStr);
		Object.assign(mongoConnectionOptions, mongoOptions);
	} catch (error) {
		throw new Error('Invalid MONGO_OPTIONS environment variable: must be valid JSON.', { cause: error });
	}
}

// Meteor's collections run on the client from @rocket.chat/models. Meteor still builds a client of its own, but
// only its default driver connects it, so it never opens a connection.
const connection = models.openConnection(mongoConnectionOptions);
const { RemoteCollectionDriver } = MongoInternals;
let driver;
MongoInternals.defaultRemoteCollectionDriver = () => {
	if (!driver) {
		driver = new RemoteCollectionDriver(process.env.MONGO_URL, {});
		Object.assign(driver.mongo, connection);
		Meteor.startup(() => connection.client.connect());
	}
	return driver;
};
