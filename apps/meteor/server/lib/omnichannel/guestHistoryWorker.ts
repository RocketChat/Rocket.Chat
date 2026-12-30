import { createHash } from 'node:crypto';
import { readFileSync, readlinkSync } from 'node:fs';

import type { IGuestHistoryLease } from '@rocket.chat/core-typings';

// A PID only identifies a process within one kernel boot and PID namespace.
function getLocalWorker(): IGuestHistoryLease['worker'] {
	if (process.platform !== 'linux') {
		return;
	}

	try {
		const boot = readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim();
		const namespace = readlinkSync('/proc/self/ns/pid');
		if (boot && namespace) {
			return { scope: createHash('sha256').update(`${boot}:${namespace}`).digest('hex'), pid: process.pid };
		}
	} catch {
		// Restricted containers may not expose procfs. Keep their leases until explicit release.
	}
}

export const localWorker = getLocalWorker();

export function hasWorkerExited(worker: IGuestHistoryLease['worker'], current = localWorker): boolean {
	if (!current || !worker || worker.scope !== current.scope || !Number.isSafeInteger(worker.pid) || worker.pid <= 0) {
		return false;
	}

	try {
		// Signal zero only checks existence. A paused worker or a reused PID must still block recovery.
		process.kill(worker.pid, 0);
		return false;
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === 'ESRCH';
	}
}
