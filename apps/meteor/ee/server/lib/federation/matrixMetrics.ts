import { federationSDK } from '@rocket.chat/federation-matrix';
import type { DeliveryStats } from '@rocket.chat/federation-sdk';
import type { MatrixDiagnosticReport } from '@rocket.chat/rest-typings';
import client from 'prom-client';

const prefix = 'rocketchat_matrix_';
let enabled = false;
let snapshot: Promise<DeliveryStats | undefined> | undefined;
let expires = 0;

export function setMatrixMetricsEnabled(value: boolean) {
	enabled = value;
	if (!value) snapshot = undefined;
}

// A scrape must not multiply database work by the number of gauges or expose driver errors.
async function readDelivery() {
	try {
		return await federationSDK.getDeliveryStats();
	} catch {
		return undefined;
	}
}

function deliveryGauge(name: string, help: string, value: (data: DeliveryStats) => number, unavailable = NaN) {
	new client.Gauge({
		name: `${prefix}delivery_${name}`,
		help,
		async collect() {
			if (!enabled) {
				this.set(NaN);
				return;
			}
			const now = Date.now();
			if (!snapshot || now >= expires) {
				expires = now + 5000;
				snapshot = readDelivery();
			}
			const data = await snapshot;
			this.set(data ? value(data) : unavailable);
		},
	});
}

deliveryGauge('up', 'Whether the Matrix delivery snapshot succeeded', () => 1, 0);
deliveryGauge('pending', 'Pending Matrix federation queue slots', ({ pending }) => pending);
deliveryGauge('largest_queue', 'Maximum pending slots for one Matrix destination', ({ largestQueue }) => largestQueue);
deliveryGauge('oldest_seconds', 'Age of the oldest Matrix federation queue head in seconds', ({ oldestAge }) => oldestAge);
deliveryGauge('max_retries', 'Maximum retries on any current Matrix federation queue head', ({ maxRetries }) => maxRetries);
deliveryGauge('blocked', 'Matrix destinations awaiting client retry or cancellation reconciliation', ({ blocked }) => blocked);
deliveryGauge('reconciling', 'Blocked Matrix destinations awaiting confirmation of a cancelled slot', ({ reconciling }) => reconciling);
deliveryGauge('refused', 'Matrix destinations whose cancellation requires operator intervention', ({ refused }) => refused);
deliveryGauge('healthy', 'Whether Matrix delivery is within operational thresholds', ({ pending, oldestAge, maxRetries, blocked }) =>
	Number(pending < 1000 && oldestAge < 300 && maxRetries < 5 && blocked === 0),
);

export const retirementFailures = new client.Counter({
	name: `${prefix}retirement_failures_total`,
	help: 'Failed Matrix device retirements or interrupted login reconciliations',
});

export const lastRetirementSweep = new client.Gauge({
	name: `${prefix}retirement_last_success_timestamp_seconds`,
	help: 'Unix time of the last complete Matrix login sweep without retirement errors on this worker',
});

const stalled = new client.Counter({
	name: `${prefix}backup_stalled_reports_total`,
	help: 'Web reports of a Matrix backup at maximum retry delay',
});
const failed = new client.Counter({
	name: `${prefix}decrypt_failed_reports_total`,
	help: 'Web reports of Matrix decryption still failing after sync',
});

export function recordMatrixDiagnostic({ backupStalled, decryptFailed }: MatrixDiagnosticReport) {
	if (backupStalled) stalled.inc();
	if (decryptFailed) failed.inc();
}
