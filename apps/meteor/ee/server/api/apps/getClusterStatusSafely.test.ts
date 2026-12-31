import { after, before, describe, it, mock } from 'node:test';

import { expect, spy } from 'chai';

class AppsEngineNoNodesFoundError extends Error {}

let getClusterStatusSafely: typeof import('./getClusterStatusSafely').getClusterStatusSafely;

const createLogger = () => ({ debug: spy(), warn: spy() });

describe('getClusterStatusSafely', () => {
	before(async () => {
		mock.module('../../../../server/services/apps-engine/service', { exports: { AppsEngineNoNodesFoundError } });
		({ getClusterStatusSafely } = await import('./getClusterStatusSafely'));
	});

	after(() => mock.restoreAll());

	it('returns the status when the lookup succeeds', async () => {
		const status = { appId: [] };

		expect(await getClusterStatusSafely(async () => status, createLogger())).to.equal(status);
	});

	it('returns undefined when no nodes are found', async () => {
		const logger = createLogger();

		const result = await getClusterStatusSafely(async () => {
			throw new AppsEngineNoNodesFoundError();
		}, logger);

		expect(result).to.be.undefined;
		expect(logger.debug).to.have.been.called.once;
		expect(logger.warn).to.not.have.been.called();
	});

	it('returns undefined and warns when the lookup fails', async () => {
		const logger = createLogger();

		const result = await getClusterStatusSafely(async () => {
			throw new Error("Service '$node.list' is not available.");
		}, logger);

		expect(result).to.be.undefined;
		expect(logger.warn).to.have.been.called.once;
	});
});
