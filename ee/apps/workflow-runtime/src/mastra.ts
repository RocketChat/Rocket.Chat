import { Mastra } from '@mastra/core/mastra';
import type { AnyWorkflow } from '@mastra/core/workflows';
import { MongoDBStore } from '@mastra/mongodb';

import type { Config } from './config';
import { createRedact, RocketChatMastraLogger } from './logger';
import { createAgents, createRunAgentWorkflow } from './runAgent';

/** Creates the run store on a connection of its own, which run fencing and so recovery depend on. */
export const createStorage = ({ url, dbName }: { url: string; dbName: string }): MongoDBStore =>
	new MongoDBStore({ id: 'workflow-runtime', uri: url, dbName });

/** A header value with an auth scheme also holds its credential alone, which a server can quote without the scheme. */
const listHeaderSecrets = (value: string): string[] => {
	const [, credential] = /^[a-z][\w-]*\s+(\S+)$/i.exec(value) ?? [];

	return credential ? [value, credential] : [value];
};

const listSecrets = ({ providers, mcpServers }: Config): string[] => [
	...Object.values(providers).flatMap(({ apiKey }) => apiKey ?? []),
	...Object.values(mcpServers).flatMap(({ headers }) => Object.values(headers).flatMap(listHeaderSecrets)),
];

/** Creates the Mastra instance with the configured agents and the built-in workflow, plus the given workflows. */
export const createMastra = (config: Config, storage: MongoDBStore, workflows: Record<string, AnyWorkflow>): Mastra => {
	const redact = createRedact(listSecrets(config));
	const logger = new RocketChatMastraLogger(redact);
	const runAgent = createRunAgentWorkflow(config, logger, redact);

	return new Mastra({ storage, agents: createAgents(config), workflows: { ...workflows, [runAgent.id]: runAgent }, logger });
};
