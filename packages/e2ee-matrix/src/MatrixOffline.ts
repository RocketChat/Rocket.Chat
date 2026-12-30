import { DehydratedDeviceKey, DeviceId, type OlmMachine, type RoomKeyInfo } from '@matrix-org/matrix-sdk-crypto-wasm';

import type { DeviceOperations, MatrixRequest } from './MatrixRequest.js';

type DehydratedUpload = DeviceOperations['putDehydratedDevice']['body'];
type Vault = { version: string; hydration: string };
type Cursor = { previous_device_id: string | null; next_batch?: string };
type Drain = { cursor: Cursor; received: boolean; imported: number };

function rustKey(secret: string) {
	const bytes = Uint8Array.from(atob(secret), (c) => c.charCodeAt(0));
	try {
		return DehydratedDeviceKey.createKeyFromArray(bytes);
	} finally {
		bytes.fill(0);
	}
}

// A mailbox can be replayed from its original pickle until all imported sessions are durably backed up.
export class MatrixOffline {
	private recipient?: { version: string; until: number } | null;

	constructor(
		private readonly machine: OlmMachine,
		private readonly request: MatrixRequest,
	) {}

	ready(version: string): boolean {
		return this.recipient?.version === version && this.recipient.until > Date.now();
	}

	private markReady(version: string): void {
		this.recipient = { version, until: Date.now() + 7 * 24 * 60 * 60 * 1000 };
	}

	// An ordinary restart can reuse enrollment. Failed live checks must retry against the server.
	async resume(vault: Vault): Promise<void> {
		if (this.ready(vault.version)) return;
		if (this.recipient === undefined) {
			const devices = this.machine.dehydratedDevices();
			let key: DehydratedDeviceKey | undefined;
			try {
				key = await devices.getDehydratedDeviceKey();
				if (key?.toBase64() === vault.hydration) return this.markReady(vault.version);
			} finally {
				key?.free();
				devices.free();
			}
		}
		await this.provision(vault);
	}

	async clear(): Promise<void> {
		this.recipient = null;
		const devices = this.machine.dehydratedDevices();
		try {
			await devices.deleteDehydratedDeviceKey();
		} finally {
			devices.free();
		}
	}

	private async remember({ version, hydration }: Vault) {
		const devices = this.machine.dehydratedDevices();
		const key = rustKey(hydration);
		try {
			await devices.saveDehydratedDeviceKey(key);
			this.markReady(version);
		} finally {
			key.free();
			devices.free();
		}
	}

	private async open({ hydration }: Vault) {
		const { device_id, device_data } = await this.request('getDehydratedDevice', {});
		if (device_id === undefined && device_data === undefined) return;
		if (typeof device_id !== 'string' || !device_id || !device_data) throw new Error('Invalid Matrix offline device');
		const devices = this.machine.dehydratedDevices();
		const key = rustKey(hydration);
		const id = new DeviceId(device_id);
		try {
			return { device_id, device: await devices.rehydrate(key, id, JSON.stringify(device_data)) };
		} finally {
			id.free();
			key.free();
			devices.free();
		}
	}

	// A logout proof must not consume messages or create a missing recipient.
	async check(vault: Vault): Promise<void> {
		const current = await this.open(vault);
		if (!current) throw new Error('Missing Matrix offline device');
		current.device.free();
	}

	async provision(vault: Vault): Promise<void> {
		this.recipient = null;
		const current = await this.open(vault);
		if (current) {
			current.device.free();
			return this.remember(vault);
		}
		await this.publish(vault, { previous_device_id: null });
	}

	async drain(vault: Vault): Promise<Drain> {
		const current = await this.open(vault);
		if (!current) return { cursor: { previous_device_id: null }, imported: 0, received: false };
		const { device, device_id } = current;
		const seen = new Set<string>();
		let after: string | undefined;
		let imported = 0;
		try {
			for (;;) {
				const { events, next_batch } = await this.request('dehydratedEvents', { device_id, ...(after && { next_batch: after }) });
				if (!Array.isArray(events) || typeof next_batch !== 'string' || !next_batch) throw new Error('Invalid Matrix offline page');
				if (!events.length) return { cursor: { previous_device_id: device_id, next_batch }, imported, received: Boolean(after) };
				if (seen.has(next_batch)) throw new Error('Repeated Matrix offline cursor');
				seen.add(next_batch);
				const changes: RoomKeyInfo[] = await device.receiveEvents(JSON.stringify(events));
				imported += changes.length;
				for (const info of changes) info.free();
				after = next_batch;
			}
		} finally {
			device.free();
		}
	}

	async replacement(backup_version: string, { hydration }: Vault, cursor: Cursor): Promise<DehydratedUpload> {
		const devices = this.machine.dehydratedDevices();
		const key = rustKey(hydration);
		let device;
		let request;
		try {
			device = await devices.create();
			request = await device.keysForUpload('Offline recovery', key);
			const upload: Omit<DehydratedUpload, 'backup_version' | keyof Cursor> = JSON.parse(request.body);
			return { ...upload, backup_version, ...cursor };
		} finally {
			request?.free();
			device?.free();
			key.free();
			devices.free();
		}
	}

	private async publish(vault: Vault, cursor: Cursor): Promise<void> {
		const data = await this.replacement(vault.version, vault, cursor);
		const result = await this.request('putDehydratedDevice', data);
		if (!data.device_id || result.device_id !== data.device_id) throw new Error('Unexpected Matrix offline recipient');
		await this.remember(vault);
	}

	async complete(vault: Vault, { cursor, received }: Drain): Promise<void> {
		if (cursor.previous_device_id && !received) await this.remember(vault);
		else await this.publish(vault, cursor);
	}
}
