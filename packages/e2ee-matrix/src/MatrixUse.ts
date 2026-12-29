import { Emitter } from '@rocket.chat/emitter';

const changes = new Emitter<{ use: string; recovery: void; backup: string }>();

// Enrollment is automatic even for people who only use native encryption. Keep actual use scoped to this login.
export const hasMatrixUse = (store: string) => localStorage.getItem(`${store}:used`) === '1';

export const markMatrixUse = (store: string) => {
	if (hasMatrixUse(store)) return;
	localStorage.setItem(`${store}:used`, '1');
	changes.emit('use', store);
};

export const hasMatrixKeyPending = (device: string) => localStorage.getItem(`rc-matrix:${device}:unconfirmed-key`) === '1';

export const setMatrixKeyPending = (device: string, pending: boolean) => {
	const store = `rc-matrix:${device}`;
	if (pending) localStorage.setItem(`${store}:unconfirmed-key`, '1');
	else localStorage.removeItem(`${store}:unconfirmed-key`);
	changes.emit('use', store);
};

export const watchMatrixUse = (store: string, update: () => void) => {
	const remove = changes.on('use', (changed) => {
		if (changed === store) update();
	});
	const onStorage = ({ key }: StorageEvent) => {
		if (key === null || key === `${store}:used` || key === `${store}:unconfirmed-key`) update();
	};
	window.addEventListener('storage', onStorage);
	return () => {
		remove();
		window.removeEventListener('storage', onStorage);
	};
};

export const notifyMatrixRecoveryChanged = () => changes.emit('recovery');
export const notifyMatrixBackupComplete = (key: string) => changes.emit('backup', key);

export const watchMatrixRecovery = (store: string, update: () => void, completed: () => void) => {
	const backup = `${store}:backup-retry`;
	const remove = changes.on('recovery', update);
	const offBackup = changes.on('backup', (key) => {
		if (key === backup) completed();
	});
	const onStorage = ({ key, newValue }: StorageEvent) => {
		if (key === backup && newValue === null) completed();
	};
	window.addEventListener('storage', onStorage);
	return () => {
		remove();
		offBackup();
		window.removeEventListener('storage', onStorage);
	};
};
