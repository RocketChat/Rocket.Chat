import type { IUser } from '@rocket.chat/core-typings';
import { cronJobs } from '@rocket.chat/cron';
import { License } from '@rocket.chat/license';
import { Logger } from '@rocket.chat/logger';
import { Users } from '@rocket.chat/models';
import type { ChangeStream } from 'mongodb';

import { settings } from '../../../../server/settings';
import { reconcileMatrixDevices } from '../../lib/federation/matrixDeviceLifecycle';
import { retirementFailures, setMatrixMetricsEnabled } from '../../lib/federation/matrixMetrics';

const logger = new Logger('MatrixDeviceObserver');
const job = 'Matrix_Device_Login_Reconciliation';
type Observer = { stream?: ChangeStream<IUser>; reconnect?: NodeJS.Timeout };
let active: Observer | undefined;

function serviceEnabled() {
	return License.hasModule('federation') && settings.get<boolean>('Federation_Service_Enabled');
}

async function reconcile(uid?: string) {
	if (!active || !serviceEnabled()) return;
	try {
		await reconcileMatrixDevices(uid);
	} catch {
		retirementFailures.inc();
		logger.warn('Matrix login reconciliation unavailable; will retry on the next sweep');
	}
}

async function observe(observer: Observer) {
	try {
		observer.stream = Users.watchLoginChanges();
		for await (const change of observer.stream) {
			if (active !== observer) return;
			if (
				change.operationType !== 'update' ||
				change.updateDescription.updatedFields?.username !== undefined ||
				change.updateDescription.removedFields?.includes('username')
			) {
				await reconcile();
			} else {
				await reconcile(change.documentKey._id);
			}
		}
	} catch {
		if (active === observer) logger.warn('Matrix login change stream unavailable; periodic reconciliation remains active');
	} finally {
		if (active === observer) {
			observer.reconnect = setTimeout(() => void observe(observer), 30_000);
			observer.reconnect.unref();
		}
	}
}

export async function configureMatrixDeviceLifecycle() {
	const enabled = serviceEnabled();
	setMatrixMetricsEnabled(enabled);
	if (!enabled) {
		if (!active) return;
		const observer = active;
		active = undefined;
		clearTimeout(observer.reconnect);
		await Promise.all([observer.stream?.close(), cronJobs.remove(job)]);
		return;
	}
	if (active) return;
	active = {};
	void observe(active);
	await Promise.all([cronJobs.add(job, '* * * * *', () => reconcile(), { renewLock: true }), reconcile()]);
}
