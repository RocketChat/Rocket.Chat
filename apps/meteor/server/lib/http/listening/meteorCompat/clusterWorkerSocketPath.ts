import cluster from 'node:cluster';
import type { Worker } from 'node:cluster';

const currentWorker = (): Pick<Worker, 'id'> | null => (cluster.isWorker && cluster.worker) || null;

/**
 * Gives each `cluster` worker a socket file of its own, named after `env.name` or the worker id. Kept to match
 * Meteor's webapp.
 */
export const clusterWorkerSocketPath = (socketPath: string, env: NodeJS.ProcessEnv, worker = currentWorker()): string =>
	worker ? `${socketPath}.${env.name || worker.id}.sock` : socketPath;
