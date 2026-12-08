import { MongoInternals } from 'meteor/mongo';

// Must be the driver copy that created `db`: GridFS recognizes the driver's own errors with `instanceof`.
export const { GridFSBucket } = MongoInternals.NpmModules.mongodb.module;
export type GridFSBucket = InstanceType<typeof GridFSBucket>;
