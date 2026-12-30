import { Emitter } from '@rocket.chat/emitter';

const changes = new Emitter<{ change: string }>();

export const notifyPeerChange = (key: string) => changes.emit('change', key);

// A first verification can update a pin without clearing a previous identity warning.
export const watchPeerTrust = (device: string, update: (peer?: string) => void) => {
	const changed = `rc-matrix:${device}:changed:`;
	const trust = `rc-matrix:${device}:trust:`;
	const onChange = (key: string) => {
		if (key.startsWith(changed)) update(key.slice(changed.length));
		else if (key.startsWith(trust)) update(key.slice(trust.length));
	};
	const onStorage = ({ key }: StorageEvent) => {
		if (key === null) update();
		else onChange(key);
	};
	const remove = changes.on('change', onChange);
	window.addEventListener('storage', onStorage);
	return () => {
		remove();
		window.removeEventListener('storage', onStorage);
	};
};

// Only a change to this login’s pinned identities should wake the room check.
export const watchPeerChanges = (device: string, update: (users: string[]) => void) => {
	const prefix = `rc-matrix:${device}:changed:`;
	const refresh = () =>
		update(
			Object.keys(localStorage)
				.filter((key) => key.startsWith(prefix))
				.map((key) => key.slice(prefix.length)),
		);
	const onChange = (key: string) => {
		if (key.startsWith(prefix)) refresh();
	};
	const onStorage = ({ key }: StorageEvent) => {
		if (key === null) refresh();
		else onChange(key);
	};
	const remove = changes.on('change', onChange);
	window.addEventListener('storage', onStorage);
	refresh();
	return () => {
		remove();
		window.removeEventListener('storage', onStorage);
	};
};
