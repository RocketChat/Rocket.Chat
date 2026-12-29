const listeners = new Map<() => void, () => void>();

export function wakeMatrix(): void {
	for (const listener of listeners.keys()) listener();
}

// Only a transport reconnect may interrupt a failed sync's backoff.
export function reconnectMatrix(): void {
	for (const reconnect of listeners.values()) reconnect();
}

export function onMatrixWake(callback: () => void, reconnect = callback): () => void {
	listeners.set(callback, reconnect);
	return () => {
		listeners.delete(callback);
	};
}
