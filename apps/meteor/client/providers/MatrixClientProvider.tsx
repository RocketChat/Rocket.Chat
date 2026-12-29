import * as engine from '@rocket.chat/e2ee-matrix/MatrixClient';
import { onMatrixIdentityAlert } from '@rocket.chat/e2ee-matrix/MatrixIdentityAlerts';
import { onMatrixWake } from '@rocket.chat/e2ee-matrix/MatrixWake';
import { MatrixClientProvider as Provider, type MatrixClient } from '@rocket.chat/ui-e2ee/client/MatrixClientContext';
import type { ReactNode } from 'react';

import '../lib/e2ee/matrixStorage';
import { getStoredItem, STORAGE_KEYS, subscribeStoredItem } from '../lib/sdk/storage';

const client: MatrixClient = {
	...engine,
	onMatrixIdentityAlert,
	onMatrixWake,
	login: {
		getDevice: () => getStoredItem(STORAGE_KEYS.MATRIX_DEVICE),
		getToken: () => getStoredItem(STORAGE_KEYS.LOGIN_TOKEN),
		subscribe: subscribeStoredItem,
	},
};

type MatrixClientProviderProps = { children: ReactNode };

const MatrixClientProvider = ({ children }: MatrixClientProviderProps) => <Provider value={client}>{children}</Provider>;

export default MatrixClientProvider;
