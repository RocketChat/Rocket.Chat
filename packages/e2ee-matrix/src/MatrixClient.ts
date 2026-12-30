import { MEGOLM_ALGORITHM } from '@rocket.chat/core-typings';

import { getMatrixHost } from './host.js';
import type * as Engine from './MatrixEngine.js';
import type { MatrixMessage } from './MatrixFailures.js';
import { isPrivateMatrixRoom, matrixMediaLimit } from './MatrixRoom.js';
import { isClearMatrixRoom, wasMatrixEncrypted } from './MatrixRoomRequest.js';
import { onMatrixWake } from './MatrixWake.js';
import { getMatrixStorage } from './storage.js';

export type { MatrixDeviceList, MatrixRoomContext, MatrixSendAttempt, VerificationAction, VerificationState } from './MatrixEngine.js';

export { isPrivateMatrixRoom, matrixMediaLimit };

let engine: typeof Engine | undefined;
let loading: Promise<typeof Engine> | undefined;
let current: Login | undefined;

// The WebAssembly bindings are too large for people who never open a Matrix room to wait for them at startup.
const load = () => {
	loading ??= import('./MatrixEngine.js').then(
		(module) => {
			engine = module;
			return module;
		},
		(error) => {
			loading = undefined;
			throw error;
		},
	);
	return loading;
};

/** The login a session was asked for, while its engine loads and after. */
type Login = {
	token: string | null;
	session?: ReturnType<typeof Engine.startMatrix>;
	stopped: boolean;
	start: () => Promise<void>;
	receive: (message: MatrixMessage) => Promise<MatrixMessage>;
};

const isUnread = ({ t, e2e, content }: MatrixMessage) => t === 'e2e' && e2e !== 'done' && content?.algorithm === MEGOLM_ALGORITHM;

/** Runs the callback once, at the first sign that the network is back or that someone is looking. */
const onceReachable = (callback: () => void) => {
	const run = () => {
		off();
		callback();
	};
	const offWake = onMatrixWake(run);
	const visible = () => {
		if (!document.hidden) run();
	};
	const off = () => {
		offWake();
		window.removeEventListener('online', run);
		document.removeEventListener('visibilitychange', visible);
	};
	window.addEventListener('online', run);
	document.addEventListener('visibilitychange', visible);
	return off;
};

/**
 * Starts the session for the current login. Operations called after this one wait for it.
 * A login that neither publishes a device nor has one waits for the first Matrix message or operation.
 */
export const startMatrix = (publish = false) => {
	const storage = getMatrixStorage();
	const host = getMatrixHost();
	let starting: Promise<void> | undefined;
	let offRetry: (() => void) | undefined;

	const login: Login = {
		token: storage.getLiveLoginToken(),
		stopped: false,
		start: () => {
			starting ??= load().then(
				({ startMatrix }) => {
					if (storage.getLiveLoginToken() !== login.token) login.stopped = true;
					if (login.stopped) return;
					offRetry?.();
					login.session = startMatrix(publish);
				},
				() => {
					console.warn('Matrix encryption could not be loaded');
					starting = undefined;
					offRetry?.();
					if (!login.stopped) offRetry = onceReachable(() => void login.start());
				},
			);
			return starting;
		},
		receive: async (message) => {
			await login.start();
			if (storage.getLiveLoginToken() !== login.token) return message;
			// The same login can restart its session while a message waits for the engine.
			if (login.stopped) return current?.token === login.token ? current.receive(message) : message;
			return login.session ? login.session.receive(message) : message;
		},
	};

	const offReceive = host.onMessageReceived(async (message) => (isUnread(message) ? login.receive(message) : message));
	current = login;
	if (publish || storage.get('MATRIX_DEVICE') || Array.from(host.messages.all()).some(isUnread)) void login.start();

	return () => {
		login.stopped = true;
		offRetry?.();
		offReceive();
		if (current === login) {
			current = undefined;
			// Text can be queued before the engine is there to clear it.
			if (!login.session) host.outbox.clear();
		}
		login.session?.stop();
	};
};

const ready = async () => {
	const login = current;
	void login?.start();
	const module = await load();
	if (current !== login || (login && !login.session)) throw new Error('Matrix session ended');
	return module;
};

/** Tells whether the session, or the one still loading, belongs to the login that was current when this was called. */
export const captureMatrixLogin: typeof Engine.captureMatrixLogin = () => {
	const login = current;
	if (engine && login?.session) return engine.captureMatrixLogin();
	if (!login?.token) return () => false;
	let started: (() => boolean) | undefined;
	void login.start().then(() => {
		if (current === login && login.session) started = engine?.captureMatrixLogin();
	});
	return () =>
		current === login && !login.stopped && getMatrixStorage().getLiveLoginToken() === login.token && (started ? started() : true);
};

// Nothing was sent before the engine was loaded, so there is nothing to acknowledge.
export const matrixEditReceipt: typeof Engine.matrixEditReceipt = (...args) => engine?.matrixEditReceipt(...args);

export const resolveMatrixRoom: typeof Engine.resolveMatrixRoom = async (room, operation) => {
	if (!isPrivateMatrixRoom(room) && !room.federation?.encryption && !wasMatrixEncrypted(room._id)) return;
	const login = current;
	const module = await ready().catch(async (error: unknown) => {
		if (!engine && (await isClearMatrixRoom(room).catch(() => false)) && current === login) return;
		throw error;
	});
	return module?.resolveMatrixRoom(room, operation);
};

export const readMatrixHistoryAbsences: typeof Engine.readMatrixHistoryAbsences = async (...args) =>
	(await ready()).readMatrixHistoryAbsences(...args);
export const readMatrixDeviceStatus: typeof Engine.readMatrixDeviceStatus = async (...args) =>
	(await ready()).readMatrixDeviceStatus(...args);
export const readMatrixLogoutStatus: typeof Engine.readMatrixLogoutStatus = async (...args) =>
	(await ready()).readMatrixLogoutStatus(...args);
export const inspectMatrixRoom: typeof Engine.inspectMatrixRoom = async (...args) => (await ready()).inspectMatrixRoom(...args);
export const listMatrixDevices: typeof Engine.listMatrixDevices = async (...args) => (await ready()).listMatrixDevices(...args);
export const approveMatrixDevice: typeof Engine.approveMatrixDevice = async (...args) => (await ready()).approveMatrixDevice(...args);
export const renameMatrixDevice: typeof Engine.renameMatrixDevice = async (...args) => (await ready()).renameMatrixDevice(...args);
export const revokeMatrixDevice: typeof Engine.revokeMatrixDevice = async (...args) => (await ready()).revokeMatrixDevice(...args);
export const setupMatrixRecovery: typeof Engine.setupMatrixRecovery = async (...args) => (await ready()).setupMatrixRecovery(...args);
export const checkMatrixRecovery: typeof Engine.checkMatrixRecovery = async (...args) => (await ready()).checkMatrixRecovery(...args);
export const confirmMatrixRecovery: typeof Engine.confirmMatrixRecovery = async (...args) => (await ready()).confirmMatrixRecovery(...args);
export const recoverMatrixDevice: typeof Engine.recoverMatrixDevice = async (...args) => (await ready()).recoverMatrixDevice(...args);
export const backupMatrixKeys: typeof Engine.backupMatrixKeys = async (...args) => (await ready()).backupMatrixKeys(...args);
export const restoreMatrixKeys: typeof Engine.restoreMatrixKeys = async (...args) => (await ready()).restoreMatrixKeys(...args);
export const resetMatrixIdentity: typeof Engine.resetMatrixIdentity = async (...args) => (await ready()).resetMatrixIdentity(...args);
export const rotateMatrixRecovery: typeof Engine.rotateMatrixRecovery = async (...args) => (await ready()).rotateMatrixRecovery(...args);
export const commitMatrixRotation: typeof Engine.commitMatrixRotation = async (...args) => (await ready()).commitMatrixRotation(...args);
export const cancelMatrixRotation: typeof Engine.cancelMatrixRotation = async (...args) => (await ready()).cancelMatrixRotation(...args);
export const verifyMatrixIdentity: typeof Engine.verifyMatrixIdentity = async (...args) => (await ready()).verifyMatrixIdentity(...args);
export const matrixGossip: typeof Engine.matrixGossip = async (...args) => (await ready()).matrixGossip(...args);
export const downloadMatrixMedia: typeof Engine.downloadMatrixMedia = async (...args) => (await ready()).downloadMatrixMedia(...args);
export const sendMatrixText: typeof Engine.sendMatrixText = async (...args) => (await ready()).sendMatrixText(...args);
export const sendMatrixAttachment: typeof Engine.sendMatrixAttachment = async (...args) => (await ready()).sendMatrixAttachment(...args);
export const sendMatrixEdit: typeof Engine.sendMatrixEdit = async (...args) => (await ready()).sendMatrixEdit(...args);
