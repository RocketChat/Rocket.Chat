const pendingKeyOf = (key: string) => `${key}_pending`;

/** The composer's copy of a draft in this browser, with the mark of text typed while the room's server draft was still unknown. */
export const composerDraftStorage = {
	read: (key: string) => ({ text: localStorage.getItem(key), pending: localStorage.getItem(pendingKeyOf(key)) !== null }),
	write: (key: string, text?: string) => {
		if (text) {
			localStorage.setItem(key, text);
			return;
		}
		localStorage.removeItem(key);
		localStorage.removeItem(pendingKeyOf(key));
	},
	markPending: (key: string, pending: boolean) => {
		if (pending) {
			localStorage.setItem(pendingKeyOf(key), '1');
		} else {
			localStorage.removeItem(pendingKeyOf(key));
		}
	},
};
