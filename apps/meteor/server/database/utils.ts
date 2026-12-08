import { setDatabase } from '@rocket.chat/models';
import { MongoInternals } from 'meteor/mongo';

const { db, client } = MongoInternals.defaultRemoteCollectionDriver().mongo;
setDatabase({ db, client });

// Must be the driver copy that created `db`: GridFS recognizes the driver's own errors with `instanceof`.
export const { GridFSBucket } = MongoInternals.NpmModules.mongodb.module;
export type GridFSBucket = InstanceType<typeof GridFSBucket>;
