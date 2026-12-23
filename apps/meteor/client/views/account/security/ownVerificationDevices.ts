import type { MatrixDeviceList, VerificationState } from '../../../lib/e2ee/matrix/MatrixClient';

export const deviceName = (id: string, displayName?: string) => {
	const name = displayName?.trim();
	return name && name !== id ? name : undefined;
};

// A pending browser must choose an active sibling with the same identity in both inventories.
export const ownVerificationDevices = (
	devices: MatrixDeviceList['devices'],
	currentDeviceId: string,
	available: VerificationState['devices'],
) => {
	const fingerprints = new Map(available.map(({ deviceId, fingerprint }) => [deviceId, fingerprint]));
	const pending = devices.find(({ deviceId }) => deviceId === currentDeviceId)?.status === 'pending';
	return devices.filter(
		({ deviceId, status, fingerprint }) =>
			deviceId !== currentDeviceId && (!pending || status === 'active') && fingerprints.get(deviceId) === fingerprint,
	);
};
