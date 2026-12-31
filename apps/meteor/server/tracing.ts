import { getMongoClient } from '@rocket.chat/models';
import { startTracing } from '@rocket.chat/tracing';

startTracing({ service: 'core', db: getMongoClient() });
