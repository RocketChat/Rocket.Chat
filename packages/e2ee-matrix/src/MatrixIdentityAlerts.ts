import { getMatrixStorage } from './storage.js';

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
