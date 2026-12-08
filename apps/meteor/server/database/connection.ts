import { setDatabase } from '@rocket.chat/models';
import { MongoInternals } from 'meteor/mongo';

const { db, client } = MongoInternals.defaultRemoteCollectionDriver().mongo;
setDatabase({ db, client });
