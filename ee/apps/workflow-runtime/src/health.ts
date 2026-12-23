import { Logger } from '@rocket.chat/logger';
import type { Db } from 'mongodb';
import polka from 'polka';

// The driver waits 30 s for a server by default, which is longer than a probe waits
const PING_TIMEOUT_MS = 5000;

const logger = new Logger('WorkflowRuntime');

type HealthChecks = {
	nodeList: () => Promise<unknown>;
	isTransporterConnected: () => Promise<boolean>;
	db: Pick<Db, 'command'>;
};

/** Creates the server whose `GET /health` answers 200 only while the broker and MongoDB are reachable. */
export const createHealthServer = ({ nodeList, isTransporterConnected, db }: HealthChecks) =>
	polka().get('/health', async (_req, res) => {
		try {
			const [connected] = await Promise.all([
				isTransporterConnected(),
				nodeList(),
				db.command({ ping: 1 }, { timeoutMS: PING_TIMEOUT_MS }),
			]);
			if (!connected) {
				throw new Error('The broker transporter is disconnected');
			}

			res.end('ok');
		} catch (err) {
			logger.error({ msg: 'Service not healthy', err });

			res.writeHead(500);
			res.end('not healthy');
		}
	});
