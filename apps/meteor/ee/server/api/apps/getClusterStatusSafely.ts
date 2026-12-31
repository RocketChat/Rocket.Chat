import { AppsEngineNoNodesFoundError } from '../../../../server/services/apps-engine/service';

type ClusterLogger = {
	debug: (message: string) => unknown;
	warn: (entry: { msg: string; err: unknown }) => unknown;
};

export async function getClusterStatusSafely<T>(fetchStatus: () => Promise<T>, logger: ClusterLogger): Promise<T | undefined> {
	try {
		return await fetchStatus();
	} catch (error) {
		if (error instanceof AppsEngineNoNodesFoundError) {
			logger.debug('Request to /apps/installed with includeClusterStatus=true, but no cluster nodes found');
		} else {
			logger.warn({ msg: 'Failed to fetch apps status from cluster, returning apps without it', err: error });
		}
		return undefined;
	}
}
