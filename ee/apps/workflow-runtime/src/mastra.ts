import { Mastra } from '@mastra/core/mastra';
import type { AnyWorkflow } from '@mastra/core/workflows';
import { MongoDBStore } from '@mastra/mongodb';

import type { Config } from './config';
import { RocketChatMastraLogger } from './logger';

/** Creates the run store on a connection of its own, which run fencing and so recovery depend on. */
export const createStorage = ({ url, dbName }: { url: string; dbName: string }): MongoDBStore =>
	new MongoDBStore({ id: 'workflow-runtime', uri: url, dbName });

export const createMastra = (_config: Config, storage: MongoDBStore, workflows: Record<string, AnyWorkflow>): Mastra =>
	new Mastra({ storage, workflows, logger: new RocketChatMastraLogger() });
