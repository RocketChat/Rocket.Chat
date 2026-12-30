export type MatrixStorageKey = 'USER_ID' | 'LOGIN_TOKEN' | 'MATRIX_DEVICE' | 'MATRIX_PARKED_LOGIN';

/** The login slots the engine shares with the application. Needed before a session exists, to retire or resume a login. */
export type MatrixLoginStorage = {
	/** The names other tabs announce in `storage` events. */
	keys: Readonly<Record<MatrixStorageKey, string>>;
	get: (key: MatrixStorageKey) => string | null;
	set: (key: MatrixStorageKey, value: string) => void;
	remove: (key: MatrixStorageKey) => void;
	/** The login token, unless it has expired. */
	getLiveLoginToken: () => string | null;
	subscribe: (listener: () => void) => () => void;
};

let connected: MatrixLoginStorage | undefined;

export const connectMatrixStorage = (storage: MatrixLoginStorage): void => {
	connected = storage;
};

export const getMatrixStorage = (): MatrixLoginStorage => {
	if (!connected) throw new Error('Matrix login storage is not connected');
	return connected;
};
