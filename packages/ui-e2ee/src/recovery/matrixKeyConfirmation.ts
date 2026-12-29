import type { MatrixDeviceList } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { hasMatrixKeyPending, setMatrixKeyPending } from '@rocket.chat/e2ee-matrix/MatrixUse';

export const matrixKeyDevice = ({ userId, currentDeviceId }: MatrixDeviceList) => JSON.stringify([userId, currentDeviceId]);

export const hasUnconfirmedKey = (device: string): boolean => hasMatrixKeyPending(device);

export const confirmMatrixKey = (device: string) => {
	if (hasUnconfirmedKey(device)) setMatrixKeyPending(device, false);
};
