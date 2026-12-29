import {
	DeviceId,
	OlmMachine,
	UserId,
	type CrossSigningBootstrapRequests,
	type CrossSigningKeyExport,
} from '@matrix-org/matrix-sdk-crypto-wasm';
import type { MatrixOperations } from '@rocket.chat/rest-typings';

import type { DeviceOperations } from './MatrixRequest.js';
import { getMatrixStorage } from './storage.js';

type Json = Record<string, unknown>;

type IdentityAlert = 'changed' | 'reset' | 'revoked';
const alerts = new Set<(reason: IdentityAlert) => void>();

export function alertMatrixIdentity(reason: IdentityAlert): void {
	for (const alert of alerts) alert(reason);
}

export function onMatrixIdentityAlert(alert: (reason: IdentityAlert) => void): () => void {
	alerts.add(alert);
	// A reset clears the shared device slot before a follower tab necessarily processes the alert.
	let device = getMatrixStorage().get('MATRIX_DEVICE');
	const receive = ({ key, newValue }: StorageEvent) => {
		if (key === getMatrixStorage().keys.MATRIX_DEVICE) device = newValue;
		if (key === getMatrixStorage().keys.LOGIN_TOKEN) device = null;
		if (!device || !key?.startsWith(`rc-matrix:${device}:changed:`) || !newValue) return;
		const [user] = JSON.parse(device);
		if (key === `rc-matrix:${device}:changed:${user}`) alert(newValue === 'reset' ? 'reset' : 'changed');
	};
	window.addEventListener('storage', receive);
	return () => {
		alerts.delete(alert);
		window.removeEventListener('storage', receive);
	};
}

export async function prepareReset(
	machine: OlmMachine,
	previousMaster: string,
	device: DeviceOperations['query']['result']['device_keys'][string][string],
) {
	const user = machine.userId.toString();
	const id = machine.deviceId.toString();
	const staged = await OlmMachine.initialize(new UserId(user), new DeviceId(id));
	try {
		const bootstrap: CrossSigningBootstrapRequests = await staged.bootstrapCrossSigning(true);
		const signing: MatrixOperations['resetIdentity']['body']['signing'] = JSON.parse(bootstrap.uploadSigningKeysRequest.body);
		const exported: CrossSigningKeyExport | undefined = await staged.exportCrossSigningKeys();
		if (!exported) throw new Error('Matrix signing was not initialized');
		const { masterKey: master, self_signing_key: selfSigning, userSigningKey: userSigning } = exported;
		if (!master || !selfSigning || !userSigning) throw new Error('Missing new Matrix signing keys');
		const key = signing.master_key;
		const unsignedMaster = { keys: key.keys, usage: key.usage, user_id: user };
		const proof = await machine.sign(JSON.stringify(unsignedMaster));
		const deviceKey = `ed25519:${id}`;
		key.signatures = { [user]: { [deviceKey]: JSON.parse(proof.asJSON())[user][deviceKey] } };

		// The signer is browser-only ESM; the shared entry point also loads in CommonJS.
		const { signAsync } = await import('@noble/ed25519');
		const { signatures: original, unsigned, ...payload } = device;
		const canonical = JSON.stringify(payload, (_, value: unknown) => {
			if (!value || Array.isArray(value) || typeof value !== 'object') return value;
			return Object.fromEntries(
				Object.keys(value)
					.sort()
					.map((name) => [name, (value as Json)[name]]),
			);
		});
		const signature = await signAsync(
			new TextEncoder().encode(canonical),
			Uint8Array.from(atob(selfSigning), (c) => c.charCodeAt(0)),
		);
		const signer = Object.keys(signing.self_signing_key.keys)[0];
		const signed = { ...payload, signatures: { [user]: { [signer]: btoa(String.fromCharCode(...signature)).replace(/=+$/, '') } } };
		const signatures = { [user]: { [id]: signed } };
		return {
			body: { previousMaster, signing, signatures },
			pending: { master: Object.values(key.keys)[0], seeds: { master, selfSigning, userSigning } },
		};
	} finally {
		staged.close();
	}
}
