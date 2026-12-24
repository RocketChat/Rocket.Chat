import { getLiveLoginToken, getStoredItem, removeStoredItem, setStoredItem, STORAGE_KEYS } from '../../sdk/storage';
import { clearMatrixLogin } from './MatrixStorage';

const retirement = 'rc-matrix:retiring:';

export const retirementKey = (device: string) => `${retirement}${device}`;

// This identifies a candidate for reauthentication, never authority to open a store.
export function isMatrixLoginParked(device: string, userId = getStoredItem(STORAGE_KEYS.USER_ID)): boolean {
	const marker = getStoredItem(STORAGE_KEYS.MATRIX_PARKED_LOGIN);
	if (!marker || device !== getStoredItem(STORAGE_KEYS.MATRIX_DEVICE)) return false;
	try {
		const parked = JSON.parse(marker);
		return (
			parked?.device === device &&
			typeof parked.userId === 'string' &&
			!!parked.userId &&
			(userId ? parked.userId === userId : !getStoredItem(STORAGE_KEYS.LOGIN_TOKEN)) &&
			!localStorage.getItem(retirementKey(device))
		);
	} catch {
		return false;
	}
}

export function parkMatrixLogin(): void {
	const device = getStoredItem(STORAGE_KEYS.MATRIX_DEVICE);
	const userId = getStoredItem(STORAGE_KEYS.USER_ID);
	if (device && userId) {
		try {
			const identity = JSON.parse(device);
			if (
				Array.isArray(identity) &&
				identity.length === 2 &&
				identity.every((part) => typeof part === 'string' && part) &&
				!localStorage.getItem(retirementKey(device))
			) {
				setStoredItem(STORAGE_KEYS.MATRIX_PARKED_LOGIN, JSON.stringify({ device, userId }));
				return;
			}
		} catch {
			console.warn('Cannot preserve expired Matrix login');
		}
	}
	retireMatrixLogin(device);
}

export function finishMatrixResume(device: string): void {
	if (getLiveLoginToken() && isMatrixLoginParked(device)) removeStoredItem(STORAGE_KEYS.MATRIX_PARKED_LOGIN);
}

const clean = async (device: string) => {
	try {
		const [userId, deviceId] = JSON.parse(device);
		await clearMatrixLogin(userId, deviceId);
		localStorage.removeItem(retirementKey(device));
	} catch {
		console.warn('Matrix device cleanup incomplete');
	}
};

// A redirect or tab close can interrupt cleanup while another tab still owns the Rust store.
export function retireMatrixLogin(device = getStoredItem(STORAGE_KEYS.MATRIX_DEVICE)): void {
	if (device === getStoredItem(STORAGE_KEYS.MATRIX_DEVICE) && getStoredItem(STORAGE_KEYS.MATRIX_PARKED_LOGIN)) {
		removeStoredItem(STORAGE_KEYS.MATRIX_PARKED_LOGIN);
	}
	if (!device) return;
	try {
		localStorage.setItem(retirementKey(device), '1');
	} catch {
		console.warn('Cannot persist pending Matrix device cleanup');
	}
	if (device === getStoredItem(STORAGE_KEYS.MATRIX_DEVICE)) removeStoredItem(STORAGE_KEYS.MATRIX_DEVICE);
	void clean(device);
}

export function resumeMatrixCleanup(): void {
	try {
		for (const key of Object.keys(localStorage)) {
			if (key.startsWith(retirement)) void clean(key.slice(retirement.length));
		}
	} catch {
		console.warn('Cannot read pending Matrix device cleanup');
	}
}
