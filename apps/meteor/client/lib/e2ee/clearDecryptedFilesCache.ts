const DECRYPTED_FILES_CACHE = 'v1';

export const clearDecryptedFilesCache = async (): Promise<void> => {
	if (!('caches' in window)) {
		return;
	}

	navigator.serviceWorker?.controller?.postMessage({ type: 'clear-decrypted-cache' });

	try {
		await window.caches.delete(DECRYPTED_FILES_CACHE);
	} catch (error) {
		console.warn('Failed to clear the decrypted files cache', error);
	}
};
